// Загружаем блок избранного после разбора страницы
document.addEventListener("DOMContentLoaded", async function () {
    // Находим место для двух избранных мастеров
    const container = document.getElementById("favorites-preview");
    // Пропускаем страницы без подборки мастеров
    if (!container) return;

    // Показываем подсказку вместо карточек
    function message(text, login = false) {
        // Освобождаем место для нового сообщения
        container.replaceChildren();
        // Создаём абзац для текста
        const p = document.createElement("p");
        // Задаём оформление подсказки в профиле
        p.className = "favorites-preview-message";
        // Вставляем сообщение без HTML
        p.textContent = text;
        // Для гостя добавляем переход ко входу
        if (login) {
            // Создаём ссылку для авторизации
            const link = document.createElement("a");
            // Передаём адрес профиля для возврата
            link.href = ClearBeautyFavorites.loginUrl();
            // Подписываем ссылку
            link.textContent = " Войти";
            // Добавляем приглашение в конец сообщения
            p.appendChild(link);
        }
        // Выводим подсказку в профиле
        container.appendChild(p);
    }

    // Следим, выполняется ли запрос
    let loading = false;
    // Обновляем краткую подборку мастеров
    async function load() {
        // Пропускаем повторный вызов до ответа
        if (loading) return;
        // Отмечаем начало загрузки
        loading = true;
        // При ошибке переходим к обработчику catch
        try {
            // Проверяем, доступно ли избранное текущему аккаунту
            if (!ClearBeautyFavorites.accountId()) {
                // Предлагаем войти для сохранения мастеров
                message("Войдите в аккаунт, чтобы сохранить мастеров.", true);
                // Выходим из обработчика
                return;
            }
            // Получаем карточки из общего списка избранного
            const favorites = await ClearBeautyFavorites.loadMasters();
            // Проверяем, есть ли кого показать
            if (!favorites.length) {
                // Объясняем, почему подборка пустая
                message("Вы ещё никого не добавили в избранное.");
                // Выходим из обработчика
                return;
            }
            // Убираем старое содержимое
            container.replaceChildren();
            // В профиле показываем только две карточки из полного списка избранного.
            for (const master of favorites.slice(0, 2)) {
                // Создаём контейнер одного мастера
                const card = document.createElement("div");
                // Назначаем компактное оформление
                card.className = "favorite-master";
                // Сохраняем номер для перехода к анкете
                card.dataset.masterId = String(master.id ?? master.Id);
                // Готовим места для фотографии, подписи и сердца
                card.innerHTML = `
                    <img alt="">
                    <div><h4></h4><p class="preview-specialty"></p><p class="preview-rating"></p><p class="preview-price"></p></div>
                    <button class="favorite-heart active" type="button" aria-label="Удалить из избранного">♥</button>`;
                // Подставляем имя из доступного поля
                const name = master.name ?? master.Name ?? "Без имени";
                // Берём фото из шаблона миниатюры
                const img = card.querySelector("img");
                // Используем имя как описание фотографии
                img.alt = name;
                // Один раз заменяем недоступное фото стандартным
                img.addEventListener("error", () => { img.src = "images/masters/master-01.jpg"; }, { once: true });
                // Выбираем снимок по общим правилам каталога
                img.src = ClearBeautyCards.photo(master);
                // Выводим имя мастера
                card.querySelector("h4").textContent = name;
                // Подставляем направление работы
                card.querySelector(".preview-specialty").textContent = master.specialization ?? master.Specialization ?? "Бьюти-мастер";
                // Используем тот же формат оценки, что в каталоге
                card.querySelector(".preview-rating").textContent = ClearBeautyCards.ratingText(master);
                // Показываем стоимость самой дешёвой услуги
                card.querySelector(".preview-price").textContent = ClearBeautyCards.priceText(master);
                // Связываем кнопку удаления с этой анкетой
                card.querySelector("button").dataset.favorite = card.dataset.masterId;
                // Добавляем карточку в профиль
                container.appendChild(card);
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // Различаем потерю входа и сбой загрузки
            message(error.authRequired ? "Подтвердите вход, чтобы увидеть избранное." : error.message, error.authRequired);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Снимаем блокировку после завершения запроса
            loading = false;
        }
    }

    // По месту клика определяем, какую карточку открыть или убрать из избранного.
    container.addEventListener("click", async function (event) {
        // Находим кнопку даже при клике по значку внутри неё
        const heart = event.target.closest(".favorite-heart");
        // Отделяем удаление от перехода к мастеру
        if (heart) {
            // Отменяем стандартное действие браузера, чтобы обработать событие на странице
            event.preventDefault();
            // Останавливаем передачу клика выше
            event.stopPropagation();
            // Игнорируем повторный клик во время запроса
            if (heart.disabled) return;
            // Временно отключаем кнопку
            heart.disabled = true;
            // При ошибке переходим к обработчику catch
            try {
                // Убираем мастера из избранного на сервере
                await ClearBeautyFavorites.remove(heart.dataset.favorite);
                // Обновляем пару карточек, чтобы подставить следующего мастера
                await load();
            // Обрабатываем ошибку предыдущей операции
            } catch (error) {
                // Показываем ошибку или открываем вход
                ClearBeautyFavorites.handleError(error);
                // Разрешаем повторить удаление
                heart.disabled = false;
            }
            // Выходим из обработчика
            return;
        }
        // Находим нажатую карточку по родительскому элементу
        const card = event.target.closest(".favorite-master");
        // Переходим к выбранному мастеру
        if (card) ClearBeautyCards.openMaster(card.dataset.masterId);
    });

    // Заполняем подборку при открытии профиля
    await load();
    // Отслеживаем смену активной вкладки
    document.addEventListener("visibilitychange", () => {
        // Учитываем изменения после возврата на вкладку
        if (document.visibilityState === "visible") load();
    });
    // Обновляем подборку после возврата через историю браузера
    window.addEventListener("pageshow", event => { if (event.persisted) load(); });
});
