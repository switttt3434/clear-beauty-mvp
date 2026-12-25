window.ClearBeautyFavorites = (function () {
    function accountId() {
        const user = window.ClearBeautyAuth?.getCurrentUser();
        const id = Number(user?.id);
        return user?.role !== "admin" && Number.isInteger(id) && id > 0 ? id : null;
    }

    function loginUrl() {
        const next = (location.pathname.split("/").pop() || "index.html") + location.search;
        return "auth.html?reauth=1&next=" + encodeURIComponent(next);
    }

    function authError() {
        const error = new Error("Войдите в свой аккаунт, чтобы пользоваться избранным.");
        error.authRequired = true;
        return error;
    }

    async function request(path = "", method = "GET") {
        const id = accountId();
        if (!id) throw authError();
        // Все запросы к избранному проходят здесь, чтобы одинаково обрабатывать ошибки входа.
        const res = await fetch("/api/favorites" + path, {
            method,
            cache: "no-store",
            headers: { "X-Expected-User-Id": String(id) }
        });
        if (res.status === 401 || res.status === 403) throw authError();
        if (!res.ok) {
            const message = await res.json().catch(() => ({}));
            throw new Error(message.message || "Не удалось обновить избранное. Попробуйте ещё раз.");
        }
        // За время запроса пользователь мог выйти или сменить аккаунт.
        if (accountId() !== id) throw authError();
        if (res.status === 204) return null;
        return res.json();
    }

    async function getIds() {
        if (!accountId()) return new Set();
        const ids = await request();
        return new Set(ids.map(String));
    }

    async function add(id) { await request("/" + encodeURIComponent(id), "PUT"); }
    async function remove(id) { await request("/" + encodeURIComponent(id), "DELETE"); }

    async function loadMasters() {
        const userId = accountId();
        const ids = await getIds();
        if (!ids.size) return [];
        // Сервер хранит номера избранных мастеров. Для карточек находим их в общем каталоге.
        const response = await fetch("/api/masters", { cache: "no-store" });
        if (!response.ok) throw new Error("Не удалось загрузить мастеров.");
        const masters = await response.json();
        const local = window.ClearBeautyMasterData?.listLocalMasters() || [];
        const seen = new Set(masters.map(m => String(m.id ?? m.Id)));
        for (const profile of local) {
            const item = ClearBeautyMasterData.toCatalogItem(profile);
            if (!seen.has(String(item.id))) {
                seen.add(String(item.id));
                masters.push(item);
            }
        }
        const selected = masters.filter(m => ids.has(String(m.id ?? m.Id)));
        const summary = await ClearBeautyReviews.getSummary();
        if (accountId() !== userId) throw authError();
        return ClearBeautyReviews.applySummary(selected, summary);
    }

    function handleError(error) {
        if (error.authRequired) location.href = loginUrl();
        else alert(error.message);
    }

    return { accountId, loginUrl, getIds, add, remove, loadMasters, handleError };
})();
