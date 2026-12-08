// Настройки NETI GO.
// 1. Создайте проект в Firebase (https://console.firebase.google.com), добавьте веб-приложение
//    и скопируйте сюда его firebaseConfig. Подробно — в README.md.
// 2. Пока firebaseConfig пустой, сайт работает в демо-режиме: данные хранятся
//    только в этом браузере, а почта не проверяется.

export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Войти могут только адреса на этом домене и его поддоменах (например, stud.nstu.ru).
// Тот же домен прописан в firestore.rules — меняйте в обоих местах.
export const ALLOWED_DOMAIN = "nstu.ru";
