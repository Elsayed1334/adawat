# قاعدة Firestore المطلوبة لموقع أدواتي

المشروع: `itqan-ifrs` — مجموعة جديدة اسمها `adawat`، وثيقة واحدة لكل مستخدم فيها
(`adawat/{uid}`) فيها: `name`, `email`, `history[]`, `favs[]`, `upd`.

## الإضافة المطلوبة في Firestore → Rules

ضيف البلوك ده جوه `match /databases/{database}/documents { ... }` مع باقي القواعد:

```
    // أدواتي: كل مستخدم بيقرا ويكتب وثيقته هو بس.
    match /adawat/{uid} {
      allow read, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['name', 'email', 'history', 'favs', 'upd'])
        && request.resource.data.name is string && request.resource.data.name.size() <= 80
        && request.resource.data.email is string && request.resource.data.email.size() <= 120
        && request.resource.data.history is list && request.resource.data.history.size() <= 100
        && request.resource.data.favs is list && request.resource.data.favs.size() <= 60
        && request.resource.data.upd is int;
    }
```

البلوك ده مش بيلمس أي قاعدة موجودة، وبيقفل المجموعة على صاحبها بس.

## إعدادات Auth المطلوبة (مرة واحدة)

1. Authentication → Sign-in method: فعّل **Email/Password** و**Google**.
2. Authentication → Settings → Authorized domains: ضيف `adawat.itqan-ifrs.com`
   (لازمة لدخول جوجل من الدومين ده).
