// Объединяем работу с избранным для всех страниц
window.ClearBeautyFavorites = (function () {
    // Проверяем, чей список избранного можно запросить
    function accountId() {
        // Берём аккаунт, если загружен модуль входа
        const user = window.ClearBeautyAuth?.getCurrentUser();
        // Переводим номер пользователя в число
        const id = Number(user?.id);
        // Исключаем локального администратора и аккаунты без номера в базе
        return user?.role !== "admin" && Number.isInteger(id) && id > 0 ? id : null;
    }

    // Собираем ссылку для повторного входа
    function loginUrl() {
        // Запоминаем страницу, на которой нажали сердечко
        const next = (location.pathname.split("/").pop() || "index.html") + location.search;
        // Просим заново войти и передаём адрес возврата
        return "auth.html?reauth=1&next=" + encodeURIComponent(next);
    }

    // Готовим ошибку, которую страницы отличают от сбоя загрузки
    function authError() {
        // Подсказываем, зачем требуется вход
        const error = new Error("Войдите в свой аккаунт, чтобы пользоваться избранным.");
        // Помечаем ошибку для перенаправления на форму
        error.authRequired = true;
        // Передаём готовую ошибку вызывающему коду
        return error;
    }

    // Общая функция для чтения и изменения избранного
    async function request(path = "", method = "GET") {
        // Запоминаем аккаунт в начале запроса
        const id = accountId();
        // Без аккаунта сразу запрашиваем вход
        if (!id) throw authError();
        // Все запросы к избранному проходят здесь, чтобы одинаково обрабатывать ошибки входа.
        const res = await fetch("/api/favorites" + path, {
            // Способ обращения к серверу
            method,
            // Запрашиваем актуальные данные без кэша
            cache: "no-store",
            // Передаём формат данных в заголовках
            headers: { "X-Expected-User-Id": String(id) }
        });
        // При отказе в доступе предлагаем повторный вход
        if (res.status === 401 || res.status === 403) throw authError();
        // Разбираем остальные ошибки сервера
        if (!res.ok) {
            // Если ответ пустой, используем пустой объект
            const message = await res.json().catch(() => ({}));
            // Передаём странице причину сбоя
            throw new Error(message.message || "Не удалось обновить избранное. Попробуйте ещё раз.");
        }
        // За время запроса пользователь мог выйти или сменить аккаунт.
        if (accountId() !== id) throw authError();
        // После успешного изменения сервер может вернуть пустой ответ
        if (res.status === 204) return null;
        // Читаем список из ответа с данными
        return res.json();
    }

    // Получаем номера избранных мастеров
    async function getIds() {
        // Гостю возвращаем пустое множество без запроса
        if (!accountId()) return new Set();
        // Запрашиваем номера у сервера
        const ids = await request();
        // Сравниваем номера как строки и убираем дубли
        return new Set(ids.map(String));
    }

    // Добавляем мастера по его номеру в адресе запроса
    async function add(id) { await request("/" + encodeURIComponent(id), "PUT"); }
    // Удаляем мастера из списка методом DELETE
    async function remove(id) { await request("/" + encodeURIComponent(id), "DELETE"); }

    // Собираем полные карточки для страницы избранного
    async function loadMasters() {
        // Фиксируем владельца списка до загрузки
        const userId = accountId();
        // Получаем сохранённые номера мастеров
        const ids = await getIds();
        // Для пустого списка пропускаем загрузку каталога
        if (!ids.size) return [];
        // Сервер хранит номера избранных мастеров. Для карточек находим их в общем каталоге.
        const response = await fetch("/api/masters", { cache: "no-store" });
        // Сообщаем, если каталог недоступен
        if (!response.ok) throw new Error("Не удалось загрузить мастеров.");
        // Разбираем массив мастеров
        const masters = await response.json();
        // Получаем анкеты, сохранённые на этом устройстве
        const local = window.ClearBeautyMasterData?.listLocalMasters() || [];
        // Запоминаем номера уже загруженных мастеров
        const seen = new Set(masters.map(m => String(m.id ?? m.Id)));
        // Проверяем каждую анкету из браузера
        for (const profile of local) {
            // Приводим анкету к формату карточки каталога
            const item = ClearBeautyMasterData.toCatalogItem(profile);
            // Пропускаем мастеров, которые уже есть в списке
            if (!seen.has(String(item.id))) {
                // Учитываем добавленный номер при следующих проверках
                seen.add(String(item.id));
                // Добавляем недостающую карточку
                masters.push(item);
            }
        }
        // Оставляем только номера из избранного
        const selected = masters.filter(m => ids.has(String(m.id ?? m.Id)));
        // Получаем средние оценки и количество отзывов
        const summary = await ClearBeautyReviews.getSummary();
        // Проверяем, что список по-прежнему нужен тому же пользователю
        if (accountId() !== userId) throw authError();
        // Возвращаем избранные карточки с рейтингом
        return ClearBeautyReviews.applySummary(selected, summary);
    }

    // Выбираем реакцию страницы на ошибку
    function handleError(error) {
        // При потере входа открываем форму авторизации
        if (error.authRequired) location.href = loginUrl();
        // Остальные ошибки показываем в окне
        else alert(error.message);
    }

    // Экспортируем действия с избранным для страниц сайта
    return { accountId, loginUrl, getIds, add, remove, loadMasters, handleError };
})();
