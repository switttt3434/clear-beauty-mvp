// Дожидаемся загрузки сетки избранного
document.addEventListener("DOMContentLoaded", async function () {
    // Находим сетку сохранённых анкет
    const container = document.querySelector(".favorites-grid");
    // Готовим место под пояснение для гостя или пустого списка
    const emptyMessage = document.querySelector(".favorites-empty");
    // Выходим, если на странице нет списка или блока сообщений
    if (!container || !emptyMessage) return;

    // Готовим сообщение вместо списка карточек
    function message(title, text, login = false) {
        // Скрываем сетку мастеров
        container.hidden = true;
        // Убираем карточки предыдущей загрузки
        container.replaceChildren();
        // Открываем область сообщения
        emptyMessage.hidden = false;
        // Удаляем старый текст и ссылки
        emptyMessage.replaceChildren();
        // Создаём место для значка
        const icon = document.createElement("div");
        // Подключаем стиль значка пустого списка
        icon.className = "favorites-empty-icon";
        // Показываем контур сердца
        icon.textContent = "♡";
        // Создаём заголовок сообщения
        const heading = document.createElement("h2");
        // Подставляем заголовок для текущей ситуации
        heading.textContent = title;
        // Создаём абзац с пояснением
        const description = document.createElement("p");
        // Выводим подсказку как обычный текст
        description.textContent = text;
        // Собираем значок, заголовок и пояснение в одном блоке
        emptyMessage.append(icon, heading, description);
        // При необходимости добавляем способ войти
        if (login) {
            // Создаём ссылку на вход
            const link = document.createElement("a");
            // Сохраняем адрес для возврата после входа
            link.href = ClearBeautyFavorites.loginUrl();
            // Оформляем ссылку как кнопку каталога
            link.className = "back-to-catalog";
            // Подписываем кнопку входа
            link.textContent = "Войти в аккаунт";
            // Размещаем её под пояснением
            emptyMessage.appendChild(link);
        }
    }

    // Флаг защищает от одновременных загрузок
    let loading = false;
    // Обновляем весь список избранного
    async function load() {
        // Пропускаем повторное событие во время запроса
        if (loading) return;
        // Отмечаем начало загрузки
        loading = true;
        // При ошибке переходим к обработчику catch
        try {
            // Проверяем доступ к личному списку
            if (!ClearBeautyFavorites.accountId()) {
                // Предлагаем гостю войти
                message("Ваше избранное", "Войдите в аккаунт, чтобы увидеть сохранённых мастеров.", true);
                // Выходим из обработчика
                return;
            }
            // Ждём карточки с ценами и рейтингом
            const masters = await ClearBeautyFavorites.loadMasters();
            // Проверяем, остались ли избранные мастера
            if (!masters.length) {
                // Подсказываем, как пополнить список
                message("Пока здесь пусто", "Добавляйте любимых мастеров в избранное, чтобы они всегда были под рукой.");
                // Выходим из обработчика
                return;
            }
            // Убираем сообщение перед показом карточек
            emptyMessage.hidden = true;
            // Открываем сетку
            container.hidden = false;
            // Очищаем старую версию списка
            container.replaceChildren();
            // У каждой карточки сразу включаем сердечко
            for (const master of masters) container.appendChild(ClearBeautyCards.create(master, true));
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // При истёкшем сеансе показываем ссылку входа
            if (error.authRequired) message("Войдите в аккаунт", "Чтобы увидеть своё избранное, подтвердите вход.", true);
            // При других сбоях показываем причину
            else message("Не удалось загрузить избранное", error.message);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Разрешаем следующее обновление даже после ошибки
            loading = false;
        }
    }

    // Один обработчик на всю сетку работает и после замены карточек.
    container.addEventListener("click", async function (event) {
        // Проверяем, нажали ли на сердечко или элемент внутри него
        const heart = event.target.closest(".favorite");
        // Обрабатываем удаление отдельно от открытия профиля
        if (heart) {
            // Отменяем стандартное действие браузера, чтобы обработать событие на странице
            event.preventDefault();
            // Не передаём клик родительским элементам
            event.stopPropagation();
            // Пропускаем повторное нажатие
            if (heart.disabled) return;
            // Ждём ответа перед следующим удалением
            heart.disabled = true;
            // При ошибке переходим к обработчику catch
            try {
                // Удаляем выбранный номер на сервере
                await ClearBeautyFavorites.remove(heart.dataset.favorite);
                // Убираем карточку после подтверждения
                heart.closest(".master-card").remove();
                // Проверяем, остались ли карточки после удаления
                if (!container.querySelector(".master-card"))
                    // После удаления последнего мастера показываем подсказку
                    message("Пока здесь пусто", "Добавляйте любимых мастеров в избранное, чтобы они всегда были под рукой.");
            // Обрабатываем ошибку предыдущей операции
            } catch (error) {
                // Предлагаем вход или выводим ошибку
                ClearBeautyFavorites.handleError(error);
                // Возвращаем возможность нажать сердце
                heart.disabled = false;
            }
            // Выходим из обработчика
            return;
        }
        // Определяем карточку по нажатому элементу
        const card = event.target.closest(".master-card");
        // Открываем мастера по номеру с карточки
        if (card) ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    // Заполняем сетку при первом открытии
    await load();
    // После возврата на вкладку учитываем изменения, сделанные на других страницах.
    document.addEventListener("visibilitychange", () => {
        // Обновляем список при возвращении на вкладку
        if (document.visibilityState === "visible") load();
    });
    // Перечитываем избранное при восстановлении страницы из памяти браузера
    window.addEventListener("pageshow", event => { if (event.persisted) load(); });
});
