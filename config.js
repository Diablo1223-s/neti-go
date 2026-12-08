// Настройки NETI GO.
// 1. Создайте проект в Firebase (https://console.firebase.google.com), добавьте веб-приложение
//    и скопируйте сюда его firebaseConfig. Подробно — в README.md.
// 2. Если firebaseConfig очистить, сайт перейдёт в демо-режим: данные будут храниться
//    только в этом браузере, а почта не будет проверяться.

export const firebaseConfig = {
  apiKey: "AIzaSyBSr8nyyeRg6e_GwwXGcWEW_iXy3hsCA2Q",
  authDomain: "neti-go.firebaseapp.com",
  projectId: "neti-go",
  storageBucket: "neti-go.firebasestorage.app",
  messagingSenderId: "13327400565",
  appId: "1:13327400565:web:09504c2e9929d063cd823c"
};

// Войти могут только адреса на этом домене и его поддоменах (например, stud.nstu.ru).
// Тот же домен прописан в firestore.rules — меняйте в обоих местах.
export const ALLOWED_DOMAIN = "nstu.ru";

// Ключ Яндекс Карт (бесплатный): https://developer.tech.yandex.ru → «Подключить API» →
// «JavaScript API и HTTP Геокодер». Вставьте ключ в кавычки. Пока ключа нет,
// сайт показывает карту OpenStreetMap.
export const YANDEX_MAPS_KEY = "5cd6b30b-d7ea-4b12-a12d-56a6a0ceef09";
