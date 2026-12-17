import Foundation
import UIKit
import WebKit
import Capacitor
import FirebaseCore
import FirebaseMessaging

/// Notifications d'Embellie sur iPhone (même principe que l'appli Entre Potes) :
/// Apple donne un jeton APNs, Firebase le change en jeton FCM, et ce jeton est passé à la page
/// (événement « native-fcm-token » + window.__embFcm) ; le site l'envoie au service des alertes.
/// Sans GoogleService-Info.plist dans l'appli : Firebase n'est pas lancé, l'appli marche sans notifications.
@objc public class FirebaseBridge: NSObject, MessagingDelegate {

    @objc public static let shared = FirebaseBridge()
    private var savedApnsToken: Data?
    private var lastToken: String?

    @objc public func configure() {
        if FirebaseApp.app() != nil { return }
        guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
              let plist = NSDictionary(contentsOfFile: path) else {
            print("[Embellie] GoogleService-Info.plist absent : notifications désactivées")
            return
        }
        guard (plist["BUNDLE_ID"] as? String) == Bundle.main.bundleIdentifier else {
            print("[Embellie] GoogleService-Info.plist d'une autre appli (BUNDLE_ID) : notifications désactivées")
            return
        }
        FirebaseApp.configure()
        Messaging.messaging().delegate = self
        Messaging.messaging().isAutoInitEnabled = true
        print("[Embellie] Firebase prêt")
    }

    @objc public func setApnsToken(_ deviceToken: Data) {
        if FirebaseApp.app() == nil { configure() }
        guard FirebaseApp.app() != nil else { return }
        savedApnsToken = deviceToken
        Messaging.messaging().apnsToken = deviceToken
        fetchToken(attempt: 1)
    }

    @objc public func logAPNsFailure(_ error: Error) {
        print("[Embellie] APNs refusé : \(error.localizedDescription)")
    }

    private func fetchToken(attempt: Int) {
        guard attempt <= 5, FirebaseApp.app() != nil else { return }
        if Messaging.messaging().apnsToken == nil, let saved = savedApnsToken { Messaging.messaging().apnsToken = saved }
        Messaging.messaging().token { [weak self] token, error in
            guard let self = self else { return }
            if let token = token, error == nil {
                self.postToken(token)
            } else {
                print("[Embellie] jeton FCM pas encore prêt (essai \(attempt)) : \(error?.localizedDescription ?? "vide")")
                DispatchQueue.main.asyncAfter(deadline: .now() + Double(attempt) * 2.0) { self.fetchToken(attempt: attempt + 1) }
            }
        }
    }

    public func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        if let token = fcmToken { postToken(token) }
    }

    /// la vue web de Capacitor (contrôleur racine de la fenêtre), sans sous-classe à déclarer
    private func webView() -> WKWebView? {
        for scene in UIApplication.shared.connectedScenes {
            guard let ws = scene as? UIWindowScene else { continue }
            for w in ws.windows {
                if let vc = w.rootViewController as? CAPBridgeViewController, let wv = vc.webView { return wv }
            }
        }
        return nil
    }

    /// le jeton va à la page ; nouvel essai si la page n'est pas encore là (lancement depuis une notification)
    private func postToken(_ token: String, attempt: Int = 1) {
        lastToken = token
        let safe = token.replacingOccurrences(of: "\\", with: "").replacingOccurrences(of: "'", with: "")
        let js = "window.__embFcm='\(safe)';window.dispatchEvent(new CustomEvent('native-fcm-token',{detail:{token:'\(safe)'}}));"
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            guard let wv = self.webView() else {
                if attempt < 10 { DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { self.postToken(token, attempt: attempt + 1) } }
                return
            }
            wv.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    /// appelé par la page (après chaque chargement) : redonne le dernier jeton connu
    @objc public func repostLastToken() {
        if let t = lastToken { postToken(t) }
    }
}
