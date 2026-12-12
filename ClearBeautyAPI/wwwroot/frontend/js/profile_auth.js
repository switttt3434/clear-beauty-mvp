document.addEventListener("DOMContentLoaded", function () {
    const guest = document.getElementById("profile-guest");
    const authed = document.getElementById("profile-authed");
    if (!guest || !authed || !window.ClearBeautyAuth) return;

    const user = ClearBeautyAuth.getCurrentUser();
    if (!user) {
        guest.hidden = false;
        authed.hidden = true;
        return;
    }

    guest.hidden = true;
    authed.hidden = false;

    ClearBeautyAuth.syncProfile(user);
});
