import UIKit
import WebKit
// petite appli : la page Alertes en ligne dans une WKWebView, avec une fausse Capacitor ; app.js remplacé selon le cas ; résultat dans la console
class H: NSObject, WKScriptMessageHandler { func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { NSLog("RESULTAT %@", "\(m.body)") } }
@main class A: UIResponder, UIApplicationDelegate {
  var window: UIWindow?; let h = H(); var n = 0; var wv: WKWebView!
  let cas = ["en ligne", "app.js", "app2.js"]
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window!.rootViewController = UIViewController(); window!.makeKeyAndVisible(); suite(); return true }
  func suite() {
    if n >= cas.count { NSLog("RESULTAT FIN"); return }
    let nom = cas[n]; n += 1; wv?.removeFromSuperview()
    let k = WKWebViewConfiguration(); k.websiteDataStore = .nonPersistent(); k.userContentController.add(h, name: "res")
    var js = "window.__js=null;"
    if nom != "en ligne" { let s = try! String(contentsOfFile: Bundle.main.path(forResource: nom, ofType: nil)!, encoding: .utf8)
      let d = try! JSONSerialization.data(withJSONObject: [s]); js = "window.__js=" + String(data: d, encoding: .utf8)! + "[0];" }
    js += """
    (function(){
     var de=Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype,'src');
     if(window.__js){var bl=URL.createObjectURL(new Blob([window.__js],{type:'text/javascript'}));
      var f=u=>/\\/app\\.js(\\?|$)/.test(String(u))?(window.__rempl=1,bl):u;
      Object.defineProperty(HTMLScriptElement.prototype,'src',{configurable:true,enumerable:true,get:de.get,set:function(v){de.set.call(this,f(v))}});
      var sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(a,v){return sa.call(this,a,a==='src'&&this.tagName==='SCRIPT'?f(v):v)};
      new MutationObserver(function(L){L.forEach(function(m){m.addedNodes.forEach(function(x){if(x.tagName==='SCRIPT'&&/\\/app\\.js(\\?|$)/.test(x.getAttribute('src')||'')){x.type='text/plain';var y=document.createElement('script');de.set.call(y,bl);window.__rempl=2;x.after(y);}})})}).observe(document,{childList:true,subtree:true});}
     window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',nativeCallback:()=>'x',nativePromise:(p,m)=>p==='PushNotifications'&&m==='checkPermissions'?Promise.resolve({receive:'prompt'}):Promise.reject(new Error('essai '+p+'.'+m))};
     var t0=Date.now(),it=setInterval(function(){var b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Notification');if(b&&b.getAttribute('aria-pressed')!=='true')b.click();
      if(Date.now()-t0>25000){clearInterval(it);webkit.messageHandlers.res.postMessage('CAS '+(window.__rempl||0)+' '+navigator.userAgent.slice(0,60)+' : '+[...document.querySelectorAll('.alst')].map(x=>x.innerText.replace(/\\s+/g,' ')).join(' | ')+' # '+(localStorage.getItem('embellie-erreurs')||'').slice(0,900));}},1000);
    })();
    """
    k.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    wv = WKWebView(frame: window!.bounds, configuration: k); window!.rootViewController!.view.addSubview(wv)
    NSLog("RESULTAT --- %@", nom)
    wv.load(URLRequest(url: URL(string: "https://embelliemeteo.com/alertes")!))
    DispatchQueue.main.asyncAfter(deadline: .now() + 40) { self.suite() }
  }
}
