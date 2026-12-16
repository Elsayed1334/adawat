/* أدواتي — حساب المستخدم: Firebase Auth + Firestore، والضيف بيفضل شغال عادي. */
(function () {
  "use strict";
  var CFG = { apiKey: "AIzaSyCWFxI-jWaO6XjdHCC8AAb780wjeWThg8U", authDomain: "itqan-ifrs.firebaseapp.com", projectId: "itqan-ifrs" };
  var COLL = "adawat";
  var LSKEY = "adawat.user.v1", FAVKEY = "adawat.favs.v1";
  var S = { ready: false, user: null, fb: null, loading: null, cbs: [] };

  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error("net")); };
      document.head.appendChild(s);
    });
  }
  function initFb() {
    if (S.loading) return S.loading;
    S.loading = load("/vendor/firebase-app-compat.js")
      .then(function () { return load("/vendor/firebase-auth-compat.js"); })
      .then(function () { return load("/vendor/firebase-firestore-compat.js"); })
      .then(function () {
        if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
        S.fb = window.firebase;
        return new Promise(function (res) {
          var done = false;
          S.fb.auth().onAuthStateChanged(function (u) { S.user = u || null; S.ready = true; if (!done) { done = true; res(S.user); } fire(S.user); });
          setTimeout(function () { if (!done) { done = true; S.ready = true; res(S.user); } }, 4000);
        });
      });
    return S.loading;
  }
  function fire(u) { S.cbs.forEach(function (cb) { try { cb(u); } catch (e) {} }); }
  function onChange(cb) { S.cbs.push(cb); if (S.ready) cb(S.user); }
  function errMsg(e) {
    var c = (e && e.code) || "";
    var M = {
      "auth/email-already-in-use": ["الإيميل ده مسجل قبل كده — سجّل دخول.", "That email is already registered — sign in."],
      "auth/invalid-email": ["الإيميل مش صحيح.", "That email is not valid."],
      "auth/weak-password": ["كلمة السر ضعيفة — ٦ حروف على الأقل.", "Weak password — at least 6 characters."],
      "auth/wrong-password": ["كلمة السر غلط.", "Wrong password."],
      "auth/user-not-found": ["مفيش حساب بالإيميل ده.", "No account with that email."],
      "auth/invalid-credential": ["الإيميل أو كلمة السر غلط.", "Wrong email or password."],
      "auth/too-many-requests": ["محاولات كتير — جرّب بعد شوية.", "Too many attempts — try later."],
      "auth/popup-blocked": ["المتصفح منع النافذة — اسمح بها وجرّب تاني.", "The browser blocked the popup — allow it and retry."],
      "auth/unauthorized-domain": ["الدومين ده مش مسموح في إعدادات Firebase.", "This domain is not authorised in the Firebase project."],
      "auth/operation-not-allowed": ["الدخول بالإيميل مش مفعّل في Firebase.", "Email sign-in is not enabled in the Firebase project."],
      "auth/network-request-failed": ["مشكلة في الشبكة.", "Network problem."],
      "auth/permission-denied-on-the-service": ["الدخول مش متاح من الدومين ده دلوقتي. كل الأدوات شغالة كضيف عادي — وجرّب تاني بعد شوية.", "Sign-in is not available from this domain yet. Every tool still works as a guest — try again later."],
      "auth/internal-error": ["مشكلة مؤقتة في خدمة الدخول. جرّب تاني.", "Temporary sign-in problem. Try again."]
    };
    var v = M[c];
    return v ? v[document.documentElement.lang === "en" ? 1 : 0] : ((e && e.message) || "خطأ");
  }

  var A = {
    init: initFb,
    onChange: onChange,
    user: function () { return S.user; },
    isSignedIn: function () { return !!S.user; },
    errMsg: errMsg,
    signUp: async function (email, pass, name) {
      await initFb();
      var c = await S.fb.auth().createUserWithEmailAndPassword(email, pass);
      if (name) { try { await c.user.updateProfile({ displayName: name }); } catch (e) {} }
      try { await S.fb.auth().currentUser.sendEmailVerification(); } catch (e) {}
      return c.user;
    },
    signIn: async function (email, pass) {
      await initFb();
      var c = await S.fb.auth().signInWithEmailAndPassword(email, pass);
      return c.user;
    },
    google: async function () {
      await initFb();
      var p = new S.fb.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      var c = await S.fb.auth().signInWithPopup(p);
      return c.user;
    },
    reset: async function (email) {
      await initFb();
      await S.fb.auth().sendPasswordResetEmail(email);
    },
    signOut: async function () {
      await initFb();
      await S.fb.auth().signOut();
    },
    rename: async function (name) {
      await initFb();
      var u = S.fb.auth().currentUser; if (!u) throw new Error("no user");
      await u.updateProfile({ displayName: name });
      await A.saveProfile({ name: name });
    },
    deleteAccount: async function () {
      await initFb();
      var u = S.fb.auth().currentUser; if (!u) throw new Error("no user");
      try { await S.fb.firestore().collection(COLL).doc(u.uid).delete(); } catch (e) {}
      await u.delete();
    }
  };

  /* ---------- data ---------- */
  function docRef() {
    var u = S.user; if (!u) return null;
    return S.fb.firestore().collection(COLL).doc(u.uid);
  }
  A.saveProfile = async function (extra) {
    var d = docRef(); if (!d) return;
    var u = S.user;
    var payload = Object.assign({ name: (u.displayName || ""), email: (u.email || ""), upd: Date.now() }, extra || {});
    await d.set(payload, { merge: true });
  };
  A.history = async function () {
    var d = docRef(); if (!d) return [];
    try { var s = await d.get(); return (s.exists && s.data().history) || []; } catch (e) { return []; }
  };
  A.pushHistory = async function (entry) {
    var d = docRef(); if (!d) return;
    try {
      await S.fb.firestore().runTransaction(async function (tx) {
        var s = await tx.get(d);
        var hist = (s.exists && s.data().history) || [];
        hist.unshift(entry);
        if (hist.length > 100) hist = hist.slice(0, 100);
        tx.set(d, { history: hist, email: (S.user.email || ""), name: (S.user.displayName || ""), upd: Date.now() }, { merge: true });
      });
    } catch (e) {}
  };
  A.clearHistory = async function () {
    var d = docRef(); if (!d) return;
    try { await d.set({ history: [], upd: Date.now() }, { merge: true }); } catch (e) {}
  };
  A.mergeLocal = async function (localEntries) {
    if (!S.user || !localEntries || !localEntries.length) return;
    var d = docRef(); if (!d) return;
    try {
      await S.fb.firestore().runTransaction(async function (tx) {
        var s = await tx.get(d);
        var hist = (s.exists && s.data().history) || [];
        var seen = {};
        hist.forEach(function (h) { seen[(h.n || "") + "|" + (h.ts || 0)] = 1; });
        localEntries.forEach(function (e) { if (!seen[(e.n || "") + "|" + (e.ts || 0)]) hist.push(e); });
        hist.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
        tx.set(d, { history: hist.slice(0, 100), email: (S.user.email || ""), name: (S.user.displayName || ""), upd: Date.now() }, { merge: true });
      });
    } catch (e) {}
  };
  A.favs = function () { try { return JSON.parse(localStorage.getItem(FAVKEY) || "[]"); } catch (e) { return []; } };
  A.toggleFav = function (id) {
    var f = A.favs(), i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.push(id);
    try { localStorage.setItem(FAVKEY, JSON.stringify(f)); } catch (e) {}
    if (S.user) { try { docRef().set({ favs: f, upd: Date.now() }, { merge: true }); } catch (e) {} }
    return f;
  };
  A.pullFavs = async function () {
    if (!S.user) return A.favs();
    try { var s = await docRef().get(); var f = (s.exists && s.data().favs) || []; localStorage.setItem(FAVKEY, JSON.stringify(f)); return f; } catch (e) { return A.favs(); }
  };
  A.pullFavsFromCloud = async function () {
    if (!S.user) return;
    try { var s = await docRef().get(); if (s.exists && s.data().favs) localStorage.setItem(FAVKEY, JSON.stringify(s.data().favs)); } catch (e) {}
  };
  window.AdawatAuth = A;
})();
