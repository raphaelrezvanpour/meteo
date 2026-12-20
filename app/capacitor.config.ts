import type { CapacitorConfig } from '@capacitor/cli';

/*
 * Applications Android et iOS d'Embellie (Capacitor 8, même technique que l'appli Entre Potes).
 *
 * Choix : l'appli ouvre le site en ligne (server.url = https://embelliemeteo.com) et y ajoute le natif
 * (notifications d'alertes par Firebase, position GPS, partage, liens externes, bouton retour, pubs AdMob).
 * Le site change tous les jours : l'appli suit d'elle-même, sans republier dans les stores.
 * Il ne faut republier que si le code natif change (nouveau plugin, icône, réglage de ce fichier).
 * Sans connexion au lancement : page locale www/hors-ligne.html (server.errorPath), propre, avec « Réessayer ».
 * Achats dans l'appli (mode soutien) : plugin RevenueCat « Purchases » (@revenuecat/purchases-capacitor), utilisé par site/pages/soutien.js.
 * Le code qui parle au natif est dans le site lui-même (site/app.js, bloc « Application mobile »),
 * actif seulement dans l'appli (window.Capacitor présent) : rien ne change pour les visiteurs du site.
 */
const SITE = 'https://embelliemeteo.com';

const config: CapacitorConfig = {
  appId: 'com.embelliemeteo.app',
  appName: 'Embellie',
  webDir: 'www',
  backgroundColor: '#ffffff',
  /* reconnu par le serveur d'embelliemeteo.com et par le site : pas de pubs AdSense ni de pixel Meta dans l'appli (AdMob à la place) */
  appendUserAgent: 'EmbellieApp/1',

  server: {
    url: SITE,
    errorPath: 'hors-ligne.html',
    /* adresses que l'appli garde à l'intérieur ; tout le reste s'ouvre dans le navigateur */
    allowNavigation: ['embelliemeteo.com', 'www.embelliemeteo.com'],
    androidScheme: 'https',
    cleartext: false,
  },

  android: {
    allowMixedContent: false,
  },

  ios: {
    contentInset: 'never',
  },

  plugins: {
    SplashScreen: {
      launchShowDuration: 2500,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      backgroundColor: '#ffffff',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      /* LIGHT = fond clair, icônes sombres ; iOS : la page commence sous la barre d'état */
      style: 'LIGHT',
      backgroundColor: '#ffffff',
      overlaysWebView: false,
    },
    SystemBars: {
      insetsHandling: 'css',
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
