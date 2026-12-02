(function (global) {
  "use strict";

  const requiredKeys = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
  const config = global.UOU_FIREBASE_CONFIG || {};

  function isConfigured() {
    return requiredKeys.every(key => typeof config[key] === "string" && config[key].trim().length > 0);
  }

  async function initialize() {
    if (!isConfigured()) {
      throw new Error("Preencha a configuração da aplicação Web do Firebase antes de inicializar os serviços.");
    }

    const [appSdk, authSdk, firestoreSdk, storageSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js"),
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js")
    ]);

    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config);
    return {
      app,
      auth: authSdk.getAuth(app),
      database: firestoreSdk.getFirestore(app),
      storage: storageSdk.getStorage(app)
    };
  }

  global.UOUFirebase = Object.freeze({
    isConfigured,
    initialize,
    status: isConfigured() ? "configured-not-connected" : "not-configured"
  });
})(window);
