// Заполняем страницу после появления блока анкеты
document.addEventListener("DOMContentLoaded", async function () {
    // Находим место для данных одного мастера
    const container = document.getElementById("master-profile");
    // Пропускаем страницы без анкеты
    if (!container) return;

    // Берём номер из ссылки или восстанавливаем последний выбор
    const masterId = new URLSearchParams(location.search).get("id") || localStorage.getItem("selectedMasterId");
    // Проверяем, удалось ли определить мастера
    if (!masterId) {
        // Предлагаем вернуться к каталогу при пустой ссылке
        container.innerHTML = `<div class="master-profile-empty"><h2>Мастер не найден</h2><a href="index.html">Вернуться</a></div>`;
        // Выходим из обработчика
        return;
    }

    // Показываем ожидание, пока загружается карточка
    container.innerHTML = "<p>Загрузка профиля...</p>";

    // При ошибке переходим к обработчику catch
    try {
        // Ждём анкету выбранного мастера
        const master = await loadMaster(masterId);
        // Сначала пробуем фото самой анкеты
        const photoUrl = master.imageUrl
            // Проверяем доступность набора местных фотографий
            || (window.ClearBeautyImages
                // Подбираем замену через общий модуль картинок
                ? ClearBeautyImages.resolveMasterPhoto(master)
                // При отсутствии модуля оставляем стандартный портрет
                : "images/masters/master-01.jpg");
        // Проверяем, есть ли свои снимки работ
        const portfolioItems = (master.portfolio && master.portfolio.length)
            // Из каждой работы берём строку пути или ссылку из объекта
            ? master.portfolio.map(p => (typeof p === "string" ? p : (p.imageUrl || p)))
            // При пустом портфолио проверяем модуль иллюстраций
            : (window.ClearBeautyImages
                // Подбираем примеры по специальности и номеру
                ? ClearBeautyImages.portfolioFor(master.specialization, master.id)
                // Без модуля используем стандартный набор сайта
                : ["images/offers/manicure.jpg", "images/offers/haircut.jpg", "images/offers/face-care.jpg"]);

        // Определяем, заполнен ли прайс-лист
        const servicesHTML = (master.services || []).length
            // Для каждой услуги показываем название, длительность и цену
            ? (master.services || []).map(s => `
            <div class="master-service-item">
                <div class="master-service-name">${escapeHtml(s.name)}</div>
                <div class="master-service-details">
                    <span class="master-service-duration">${Number(s.durationMinutes) || 0} мин</span>
                    <span class="master-service-price">${Number(s.price) || 0} ₽</span>
                </div>
            </div>`).join("")
            // Подсказываем, что прайс ещё пуст
            : '<p style="color:#888;">Услуги пока не добавлены.</p>';

        // Проверяем, есть ли фото для галереи
        const portfolioHTML = portfolioItems.length
            // Создаём отдельную миниатюру для каждого пути
            ? portfolioItems.map(src => `
            <div class="master-portfolio-item"><img src="${escapeAttr(src)}" alt="Работа"></div>`).join("")
            // При пустой галерее показываем пояснение
            : '<p style="color:#888;">Портфолио пока пусто.</p>';

        // Выясняем, просматривает ли мастер собственную страницу
        const isOwn = window.ClearBeautyAuth && ClearBeautyAuth.isMaster()
            // Для сравнения нужна локальная анкета
            && window.ClearBeautyMasterData
            // Проверяем наличие профиля у текущего мастера
            && ClearBeautyMasterData.getCurrent()
            // Сравниваем номера карточек
            && (String(ClearBeautyMasterData.getCurrent().id) === String(master.id)
                // Дополнительно сверяем владельцев по номерам аккаунтов
                || (master.userId != null && String(master.userId) === String(ClearBeautyAuth.getCurrentUser()?.id)));

        // Собираем шапку, адрес, услуги, портфолио, отзывы и блок записи
        container.innerHTML = `
            <section class="master-profile-main">
                <div><img src="${escapeAttr(photoUrl)}" alt="${escapeAttr(master.name)}" class="master-profile-photo" onerror="this.src='images/masters/master-01.jpg'"></div>
                <div class="master-profile-info">
                    <div class="master-profile-name-row">
                        <h1 class="master-profile-name">${escapeHtml(master.name)}</h1>
                        <button class="favorite master-profile-favorite" type="button" data-favorite="${escapeAttr(master.id)}"></button>
                    </div>
                    <div class="master-profile-specialty">${escapeHtml(master.specialization || "Бьюти-мастер")}</div>
                    <div class="master-profile-rating" id="master-rating-summary"><span>Загрузка рейтинга…</span></div>
                    <p class="master-profile-description">${escapeHtml(master.description || "Описание скоро появится.")}</p>
                    ${master.experience ? `<div class="master-profile-experience">Опыт работы: <strong>${escapeHtml(master.experience)}</strong></div>` : ""}
                    ${isOwn ? '<p style="margin-top:12px;"><a href="master_cabinet.html" style="color:#71569f;font-weight:600;">Редактировать профиль</a></p>' : ""}
                </div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Место работы</h2>
                <div class="master-workplace">
                    <div class="master-workplace-name">${escapeHtml(master.salon || master.district || "Салон / частный мастер")}</div>
                    <div class="master-workplace-address">📍 ${escapeHtml([master.district, master.address].filter(Boolean).join(", ") || "Адрес не указан")}</div>
                </div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Услуги и цены</h2>
                <div class="master-services-list">${servicesHTML}</div>
            </section>
            <section class="profile-section">
                <h2 class="profile-section-title">Работы мастера</h2>
                <div class="master-portfolio">${portfolioHTML}</div>
            </section>
            <section class="profile-section" id="reviews">
                <h2 class="profile-section-title" id="master-reviews-title">Отзывы</h2>
                <div id="review-form-container"></div>
                <div class="master-reviews" id="master-reviews-list" aria-live="polite">
                    <p class="review-empty">Загрузка отзывов…</p>
                </div>
            </section>
            <section class="profile-section master-booking" id="booking">
                <h2 class="profile-section-title">Запись к мастеру</h2>
                ${renderBookingBlock(master)}
            </section>
        `;

        // Подключаем выбор даты и отправку после создания формы
        bindBookingForm(master);
        // Настраиваем кнопку избранного
        bindFavoriteButton(master);
        // Загружаем рейтинг и список отзывов
        ClearBeautyReviews.initProfile(master);
        // Для прямой ссылки на отзывы прокручиваем страницу до них
        if (location.hash === "#reviews") {
            // Переносим читателя к заголовку отзывов
            document.getElementById("reviews")?.scrollIntoView();
        }
    // Обрабатываем ошибку предыдущей операции
    } catch (error) {
        // Вместо анкеты выводим причину ошибки обычным текстом
        container.innerHTML = `<div class="master-profile-empty"><h2>Ошибка</h2><p>${escapeHtml(error.message)}</p></div>`;
    }
});

// Загружаем карточку по ссылке или сохранённому выбору
async function loadMaster(masterId) {
    // По префиксу local ищем старую анкету браузера
    const local = String(masterId).startsWith("local-") && window.ClearBeautyMasterData && ClearBeautyMasterData.getById(masterId);
    // Для неё проверяем наличие опубликованной версии
    if (local) {
        // Старые ссылки с local-id переводим на реальную карточку из Neon.
        // Для анкеты из браузера ищем карточку в базе по номеру пользователя.
        const res = await fetch(`/api/masters/by-user/${encodeURIComponent(local.userId)}`);
        // При успехе отдаём свежую карточку
        if (res.ok) return res.json();
        // Если публикации ещё нет, показываем локальные данные
        if (res.status === 404) return ClearBeautyMasterData.toCatalogItem(local);
        // Сообщаем о других ошибках запроса анкеты
        throw new Error("Не удалось загрузить карточку мастера из базы.");
    }

    // Для обычного номера обращаемся прямо к мастеру
    const response = await fetch(`/api/masters/${encodeURIComponent(masterId)}`);
    // При неудаче сообщаем, что карточка недоступна
    if (!response.ok) throw new Error("Мастер не найден");
    // Возвращаем разобранные данные мастера
    return response.json();
}

// Готовим текстовые поля для HTML
function escapeHtml(value) {
    // Превращаем специальные знаки в текстовые обозначения
    return String(value || "")
        // Сначала заменяем амперсанд, чтобы сохранить последующие HTML-коды
        .replace(/&/g, "&amp;")
        // Экранируем начало тега
        .replace(/</g, "&lt;")
        // Экранируем двойные кавычки внутри атрибута
        .replace(/"/g, "&quot;");
}

// Готовим значение для вставки в кавычки атрибута
function escapeAttr(value) {
    // Используем общее экранирование разметки
    return escapeHtml(value);
}

// Подключаем избранное для открытого мастера
async function bindFavoriteButton(master) {
    // Находим сердечко в шапке анкеты
    const button = document.querySelector(".master-profile-favorite");
    // Без кнопки или функций избранного пропускаем настройку
    if (!button || !window.ClearBeautyFavorites || !window.ClearBeautyCards) return;

    // Приводим номер к формату списка избранного
    const id = String(master.id);
    // До ответа считаем сердечко пустым
    let selected = false;
    // Отслеживаем запрос изменения списка
    let busy = false;

    // Приводим кнопку в соответствие с данными
    const paint = () => {
        // Обновляем значок и его подпись
        ClearBeautyCards.setHeart(button, selected);
        // Отключаем нажатие во время запроса
        button.disabled = busy;
    };

    // При ошибке переходим к обработчику catch
    try {
        // Получаем номера сохранённых мастеров
        const ids = await ClearBeautyFavorites.getIds();
        // Ищем текущего мастера в списке
        selected = ids.has(id);
    // Обрабатываем ошибку предыдущей операции
    } catch (error) {
        // Разбираем ошибку первоначальной проверки
        ClearBeautyFavorites.handleError(error);
    }
    // Выводим исходное состояние сердечка
    paint();

    // Переключаем избранное по нажатию
    button.addEventListener("click", async event => {
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        event.preventDefault();
        // Исключаем клик по окружающему блоку
        event.stopPropagation();
        // Игнорируем двойной клик
        if (busy) return;
        // Проверяем вход в аккаунт клиента
        if (!ClearBeautyFavorites.accountId()) {
            // Ведём гостя на вход с возвратом к мастеру
            location.href = ClearBeautyFavorites.loginUrl();
            // Выходим из обработчика
            return;
        }

        // Отмечаем начало изменения
        busy = true;
        // Показываем недоступное состояние кнопки
        paint();
        // При ошибке переходим к обработчику catch
        try {
            // Если сердце закрашено, убираем мастера
            if (selected) {
                // Ждём подтверждения удаления
                await ClearBeautyFavorites.remove(id);
                // Снимаем отметку после ответа
                selected = false;
            // Если мастер ещё не сохранён, выполняем добавление
            } else {
                // Сохраняем нового мастера в избранном
                await ClearBeautyFavorites.add(id);
                // Запоминаем успешное добавление
                selected = true;
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (error) {
            // Сообщаем о сбое изменения списка
            ClearBeautyFavorites.handleError(error);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Разрешаем новые нажатия после ответа
            busy = false;
            // Показываем последнее подтверждённое состояние
            paint();
        }
    });
}

// Выбираем содержимое раздела записи
function renderBookingBlock(master) {
    // Проверяем, опубликована ли анкета в базе
    if (master.isLocalMaster) {
        // Для анкеты из браузера объясняем ограничение записи
        return '<div class="booking-auth-gate">Онлайн-запись станет доступна после сохранения профиля мастера в базе данных.</div>';
    }
    // Узнаём, вошёл ли посетитель
    const loggedIn = window.ClearBeautyAuth && ClearBeautyAuth.isLoggedIn();
    // Для гостя готовим переход к форме входа
    if (!loggedIn) {
        // Запоминаем страницу мастера для возврата
        const next = "master_profile.html";
        // Проверяем наличие общей функции создания ссылки
        const authUrl = window.ClearBeautyAuth
            // Используем правила авторизации сайта
            ? ClearBeautyAuth.authPageUrl(next)
            // При отсутствии функции собираем адрес вручную
            : ("auth.html?next=" + encodeURIComponent(next));
        // Вместо полей записи выводим приглашение войти
        return `
            <div class="booking-auth-gate">
                Вы не вошли в аккаунт. Запись к мастеру доступна только после авторизации.
                <br><a href="${authUrl}">Войти или зарегистрироваться</a>
            </div>`;
    }

    // Берём контактные данные текущего клиента
    const user = ClearBeautyAuth.getCurrentUser() || {};
    // Соединяем имя и фамилию для формы
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    // При отсутствии телефона оставляем поле пустым
    const phone = user.phone || "";
    // Подготавливаем варианты услуг
    const services = master.services || [];

    // Проверяем, есть ли услуга для записи
    if (!services.length) {
        // Объясняем, почему запись пока недоступна
        return '<div class="booking-auth-gate">У этого мастера пока нет услуг для записи.</div>';
    }

    // Выводим выбор услуги, дня и часа с заполненными контактами
    return `
        <form class="master-booking-form" id="master-booking-form">
            <label>Услуга
                <select id="booking-service" required>
                    <option value="">Выберите услугу</option>
                    ${services.map(s => `<option value="${s.id}">${escapeHtml(s.name)} — ${Number(s.price) || 0} ₽</option>`).join("")}
                </select>
            </label>
            <label>Дата <input type="date" id="booking-date" required></label>
            <label>Время
                <select id="booking-time" required>
                    <option>10:00</option><option>11:00</option><option>12:00</option>
                    <option>13:00</option><option>14:00</option><option>15:00</option>
                    <option>16:00</option><option>17:00</option><option>18:00</option>
                </select>
            </label>
            <label>Ваше имя <input type="text" id="booking-name" required value="${escapeAttr(name)}"></label>
            <label>Телефон <input type="tel" id="booking-phone" required value="${escapeAttr(phone)}"></label>
            <button type="submit" class="master-booking-submit">Подтвердить запись</button>
        </form>`;
}

// Подключаем проверку времени и создание визита
function bindBookingForm(master) {
    // Находим созданную форму записи
    const form = document.getElementById("master-booking-form");
    // Для гостя или мастера без услуг формы нет
    if (!form) return;

    // Получаем календарь выбора визита
    const dateInput = document.getElementById("booking-date");
    // Ищем список часов приёма
    const timeSelect = document.getElementById("booking-time");
    // Находим кнопку подтверждения визита
    const submitBtn = form.querySelector(".master-booking-submit");

    // Берём текущую дату на устройстве
    const today = new Date();
    // Учитываем часовой пояс, чтобы минимальной датой был сегодняшний день
    dateInput.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split("T")[0];

    // Загружаем занятые часы мастера на выбранную дату и блокируем их в списке
    async function loadBusySlots() {
        // Читаем выбранный день
        const dateValue = dateInput.value;
        // Ждём выбора мастера и даты
        if (!dateValue || !master?.id) return;

        // При ошибке переходим к обработчику catch
        try {
            // Получаем занятые часы и переводим время в часовой пояс браузера.
            const res = await fetch(
                // Кодируем оба параметра адреса
                `/api/bookings/busy-slots?masterId=${encodeURIComponent(master.id)}&date=${encodeURIComponent(dateValue)}`,
                // Передаём данные текущего сеанса
                { credentials: "include" }
            );
            // При отказе оставляем варианты без обновления
            if (!res.ok) return;

            // Разбираем занятые интервалы
            const busyList = await res.json();
            // Собираем уникальные часы для быстрой проверки
            const busyHours = new Set(
                // Для пустого ответа используем пустой массив
                (Array.isArray(busyList) ? busyList : [])
                    // Преобразуем элементы списка для следующего шага
                    .map(iso => new Date(iso))
                    // Оставляем только подходящие значения
                    .filter(d => {
                        // Составляем дату из местных года, месяца и дня
                        const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                        // Оставляем визиты на выбранную местную дату
                        return localDate === dateValue;
                    })
                    // Преобразуем элементы списка для следующего шага
                    .map(d => `${String(d.getHours()).padStart(2, "0")}:00`)
            );


            // Запомним самое раннее свободное время
            let firstAvailable = null;
            // Проверяем каждый вариант времени в списке
            timeSelect.querySelectorAll("option").forEach(opt => {
                // Убираем прежнюю пометку занятости перед сравнением
                const slot = opt.value || opt.textContent.replace(" (занято)", "").trim();
                // Сохраняем чистое время для отправки
                opt.value = slot;
                // Проверяем наличие часа среди занятых
                const isBusy = busyHours.has(slot);
                // Запрещаем выбор занятого времени
                opt.disabled = isBusy;
                // Добавляем пояснение рядом с занятым часом
                opt.textContent = isBusy ? `${slot} (занято)` : slot;
                // Запоминаем первый доступный вариант
                if (!isBusy && !firstAvailable) firstAvailable = slot;
            });

            // Проверяем, стал ли выбранный ранее час недоступным
            if (timeSelect.selectedOptions[0]?.disabled) {
                // Переключаемся на свободный час или очищаем выбор
                timeSelect.value = firstAvailable || "";
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Оставляем сообщение о сбое проверки в консоли
            console.warn("Не удалось загрузить занятые слоты:", err);
        }
    }

    // При смене даты заново проверяем свободное время.
    dateInput.addEventListener("change", loadBusySlots);

    // Обрабатываем подтверждение визита клиентом
    form.addEventListener("submit", async function (e) {
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        e.preventDefault();

        // Переводим номер выбранной услуги в целое число
        const serviceId = parseInt(document.getElementById("booking-service").value, 10);
        // Читаем день при отправке
        const bookingDate = dateInput.value;
        // Берём выбранный час
        const bookingTime = timeSelect.value;
        // Берём имя после возможных правок клиента
        const clientName = document.getElementById("booking-name").value;
        // Читаем номер для связи по визиту
        const clientPhone = document.getElementById("booking-phone").value;

        // Проверяем услугу, время и контакты
        if (!serviceId || !bookingDate || !bookingTime) {
            // Просим заполнить форму полностью
            alert("Заполните все поля и выберите свободное время.");
            // Выходим из обработчика
            return;
        }

        // Повторно проверяем аккаунт перед отправкой
        const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
        // Учитываем выход из аккаунта при открытой форме
        if (!user) {
            // Предупреждаем о необходимости входа
            alert("Сначала войдите в аккаунт.");
            // Открываем авторизацию со ссылкой возврата
            window.location.href = "auth.html?next=" + encodeURIComponent("master_profile.html");
            // Выходим из обработчика
            return;
        }

        // Соединяем дату и время по местным часам клиента
        const localDateTime = new Date(`${bookingDate}T${bookingTime}:00`);

        // Собираем поля визита для сервера
        const booking = {
            // Номер выбранной услуги
            serviceId: serviceId,
            // Номер аккаунта владельца
            userId: user.id,
            // Имя посетителя в заявке
            clientName: clientName,
            // Контактный номер посетителя
            clientPhone: clientPhone,
            // Начало визита в общем формате даты и времени
            bookingDate: localDateTime.toISOString()
        };


        // Блокируем повторное нажатие, пока сервер создаёт запись.
        if (submitBtn) submitBtn.disabled = true;
        // При ошибке переходим к обработчику catch
        try {
            // Отправляем новую запись в базу через API
            const res = await fetch("/api/bookings", {
                // Способ обращения к серверу
                method: "POST",
                // Передаём формат данных в заголовках
                headers: { "Content-Type": "application/json" },
                // Указываем, когда браузеру передавать данные сеанса
                credentials: "include",
                // Собираем содержимое запроса
                body: JSON.stringify(booking)
            });

            // Проверяем, принимает ли сервер текущий сеанс
            if (res.status === 401 || res.status === 403) {
                // Объясняем, почему нужен новый вход
                alert("Войдите заново, чтобы записаться на услугу.");
                // Открываем форму с обязательным повторным входом
                location.href = "auth.html?reauth=1&next=" + encodeURIComponent("master_profile.html" + location.search + "#booking");
                // Выходим из обработчика
                return;
            }

            // Код 409 означает конфликт с другой записью
            if (res.status === 409) {
                // Читаем подробности конфликта, если они есть
                const errData = await res.json().catch(() => ({}));
                // Просим выбрать другой час
                alert(errData.message || "На это время мастер уже занят. Выберите другое время.");
                // Сразу обновляем занятость на выбранный день
                await loadBusySlots();
                // Выходим из обработчика
                return;
            }

            // Проверяем остальные причины отказа
            if (!res.ok) {
                // Получаем текст ошибки целиком
                const errText = await res.text();
                // При пустом ответе сообщаем код ошибки
                throw new Error(errText || ("Ошибка сервера: " + res.status));
            }

            // Читаем подтверждение с номером записи
            const saved = await res.json();
            // Показываем итоговые данные визита
            showBookingSuccess(saved, master, bookingDate, bookingTime);

            // Сохраняем выбранную дату и сразу помечаем записанный час как занятый
            const keepDate = dateInput.value;
            // Возвращаем поля формы к исходным значениям
            this.reset();
            // Восстанавливаем день визита
            dateInput.value = keepDate;
            // Теперь только что выбранное время должно стать занятым
            await loadBusySlots();
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Сообщаем клиенту о неудачной записи
            alert("Ошибка: " + err.message);
            // Сохраняем подробности для разбора ошибки
            console.error(err);
        // Выполняем очистку при любом результате запроса
        } finally {
            // Вновь разрешаем отправку даже после сбоя
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}

// Плашка-подтверждение записи
function showBookingSuccess(saved, master, date, time) {
    // Проверяем наличие старого уведомления
    const existing = document.querySelector(".booking-success-banner");
    // Удаляем предыдущее подтверждение, чтобы окна не перекрывались
    if (existing) existing.remove();

    // Создаём отдельный блок уведомления
    const banner = document.createElement("div");
    // Назначаем оформление успешной записи
    banner.className = "booking-success-banner";
    // Задаём положение и размер окна поверх страницы
    banner.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 9999;
        background: #ffffff;
        border: 1px solid #d6c6eb;
        border-left: 5px solid #71569f;
        border-radius: 12px;
        padding: 18px 22px;
        box-shadow: 0 10px 30px rgba(113, 86, 159, 0.18);
        max-width: 340px;
        font-family: Arial, sans-serif;
    `;
    // Выводим номер визита и добавляем кнопки перехода в профиль и закрытия
    banner.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
            <div style="width:32px;height:32px;border-radius:50%;background:#e9f4ea;color:#6c9a74;display:flex;align-items:center;justify-content:center;font-size:18px;">✓</div>
            <strong style="font-size:14px;color:#302b48;">Вы записаны!</strong>
        </div>
        <div style="font-size:12px;color:#625d76;line-height:1.6;">
            <div><b>Запись №${saved.id}</b></div>
            <div>Мастер: ${escapeHtml(master.name)}</div>
            <div>Дата: ${date} в ${time}</div>
        </div>
        <div style="margin-top:12px;display:flex;gap:8px;">
            <a href="profile_beauty.html" style="flex:1;text-align:center;background:#71569f;color:#fff;padding:8px;border-radius:8px;text-decoration:none;font-size:12px;">В мой профиль</a>
            <button onclick="this.closest('.booking-success-banner').remove()" style="flex:1;background:#f0eafb;color:#71569f;border:none;padding:8px;border-radius:8px;font-size:12px;cursor:pointer;">Закрыть</button>
        </div>
    `;
    // Помещаем окно поверх содержимого сайта
    document.body.appendChild(banner);

    // Через 15 секунд автоматически убираем подтверждение
    setTimeout(() => banner.remove(), 15000);
}
