// Выбираем вид профиля после загрузки страницы
document.addEventListener("DOMContentLoaded", function () {
    // Находим приглашение для гостя
    const guest = document.getElementById("profile-guest");
    // Находим содержимое личного кабинета
    const authed = document.getElementById("profile-authed");
    // Для переключения нужны оба блока и функции входа
    if (!guest || !authed || !window.ClearBeautyAuth) return;

    // Гостю показываем приглашение войти, а после входа открываем профиль.
    const user = ClearBeautyAuth.getCurrentUser();
    // Если входа нет, включаем гостевой режим
    if (!user) {
        // Показываем приглашение войти
        guest.hidden = false;
        // Скрываем личные данные
        authed.hidden = true;
        // Выходим из обработчика
        return;
    }

    // После входа убираем приглашение
    guest.hidden = true;
    // Открываем разделы личного кабинета
    authed.hidden = false;

    // Синхронизируем поля профиля с текущим аккаунтом
    ClearBeautyAuth.syncProfile(user);

    // Ссылку на кабинет видят только мастера.
    const masterLink = document.getElementById("profile-master-link");
    // Проверяем наличие ссылки и роль пользователя
    if (masterLink && ClearBeautyAuth.isMaster(user)) {
        // Открываем мастеру переход к рабочей анкете
        masterLink.hidden = false;
    }

    // Находим подпись под именем в боковом меню
    const roleHint = document.querySelector(".profile-user-mini p");
    // Заполняем подпись роли, если она есть в шаблоне
    if (roleHint) {
        // Для мастера выводим его специализацию на сайте как роль
        if (ClearBeautyAuth.isMaster(user)) roleHint.textContent = "Мастер Clear Beauty";
        // Отдельно обозначаем администратора
        else if (ClearBeautyAuth.isAdmin(user)) roleHint.textContent = "Администратор";
        // Остальным показываем обычную подпись клиента
        else roleHint.textContent = "Пользователь Clear Beauty";
    }
});
