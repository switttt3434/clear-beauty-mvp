document.addEventListener("DOMContentLoaded", function () {
    const guest = document.getElementById("profile-guest");
    const authed = document.getElementById("profile-authed");
    if (!guest || !authed || !window.ClearBeautyAuth) return;

    // Гостю показываем приглашение войти, а после входа открываем профиль.
    const user = ClearBeautyAuth.getCurrentUser();
    if (!user) {
        guest.hidden = false;
        authed.hidden = true;
        return;
    }

    guest.hidden = true;
    authed.hidden = false;

    ClearBeautyAuth.syncProfile(user);

    // Ссылку на кабинет видят только мастера.
    const masterLink = document.getElementById("profile-master-link");
    if (masterLink && ClearBeautyAuth.isMaster(user)) {
        masterLink.hidden = false;
    }

    const roleHint = document.querySelector(".profile-user-mini p");
    if (roleHint) {
        if (ClearBeautyAuth.isMaster(user)) roleHint.textContent = "Мастер Clear Beauty";
        else if (ClearBeautyAuth.isAdmin(user)) roleHint.textContent = "Администратор";
        else roleHint.textContent = "Пользователь Clear Beauty";
    }
});
