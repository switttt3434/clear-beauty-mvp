// Объединяем рейтинг каталога и отзывы в анкете
window.ClearBeautyReviews = (function () {
    // Задаём общий адрес запросов отзывов
    const api = "/api/reviews";

    // Запрашиваем оценки всех мастеров одним запросом
    async function getSummary() {
        // Для каталога запрашиваем общие оценки мастеров без текста каждого отзыва.
        const response = await fetch(api + "/summary", { cache: "no-store" });
        // Сообщаем о проблеме загрузки оценок
        if (!response.ok) throw new Error("Не удалось загрузить рейтинг");
        // Читаем строки со средними баллами
        const rows = await response.json();
        // Индексируем сводку по строковому номеру мастера
        return new Map(rows.map(row => [String(row.masterId), row]));
    }

    // Дополняем карточки данными отзывов
    function applySummary(masters, summary) {
        // Создаём обновлённый список без изменения исходных карточек
        return masters.map(master => {
            // Находим оценку по номеру текущей карточки
            const row = summary.get(String(master.id ?? master.Id));
            // Подставляем балл и число отзывов с учётом отсутствующих данных
            return { ...master, rating: row?.rating ?? null, reviewsCount: row?.reviewsCount ?? 0 };
        });
    }

    // Строим адрес отзывов для одного мастера
    function reviewUrl(master) {
        // Кодируем номер карточки как часть пути
        return api + "/" + encodeURIComponent(master.id);
    }

    // Готовим повторный вход перед публикацией
    function loginUrl(master) {
        // Запоминаем страницу мастера и раздел отзывов
        const next = "master_profile.html?id=" + encodeURIComponent(master.id) + "#reviews";
        // Требуется повторный вход после обновления проекта (старая сессия была только в браузере).
        return "auth.html?reauth=1&next=" + encodeURIComponent(next);
    }

    // Объясняем, зачем нужно войти
    function showGate(container, master, message) {
        // Заменяем форму сообщением и ссылкой для входа
        container.innerHTML = '<div class="review-auth-gate"><p></p><a class="review-login-link">Войти в аккаунт</a></div>';
        // Объясняем, почему вход требуется снова
        container.querySelector("p").textContent = message;
        // Добавляем адрес входа с возвратом к отзывам
        container.querySelector("a").href = loginUrl(master);
    }

    // Показываем ограничение по визитам
    function showBookingGate(container, message) {
        // Выводим подсказку вместо редактора отзыва
        container.innerHTML = '<div class="review-auth-gate"><p></p><a class="review-login-link" href="#booking">Записаться к мастеру</a></div>';
        // Выводим причину ограничения публикации
        container.querySelector("p").textContent = message;
    }

    // Проверяем, есть ли запись пользователя к этому мастеру
    async function hasVisitedMaster(userId, master) {
        // Приводим номер мастера к строке
        const masterId = String(master.id ?? master.Id);
        // Загружаем историю записей клиента
        const response = await fetch(`/api/bookings/user/${encodeURIComponent(userId)}`, { cache: "no-store" });
        // При отказе сервера визит подтвердить нельзя
        if (!response.ok) return false;
        // Разбираем полученную историю
        const payload = await response.json();
        // Используем только массив записей
        const bookings = Array.isArray(payload) ? payload : [];
        // Исключаем отменённые визиты
        const active = bookings.filter(b => String(b.status ?? b.Status ?? "").toLowerCase() !== "cancelled");
        // Без оставшихся записей проверка окончена
        if (!active.length) return false;

        // Сверяем карточку мастера с данными каталога, чтобы найти визиты к нему.
        const mastersResponse = await fetch("/api/masters", { cache: "no-store" });
        // Без каталога нельзя сопоставить услугу с мастером
        if (!mastersResponse.ok) return false;
        // Читаем список анкет
        const masters = await mastersResponse.json();
        // Создаём справочник владельцев услуг
        const serviceToMaster = new Map();
        // Обходим всех мастеров из ответа
        for (const item of masters) {
            // Сохраняем номер текущего мастера
            const mid = String(item.id ?? item.Id);
            // Проверяем услуги в его прайс-листе
            for (const service of item.services ?? item.Services ?? []) {
                // Получаем числовой номер услуги
                const sid = Number(service.id ?? service.Id);
                // Привязываем корректный номер услуги к мастеру
                if (!Number.isNaN(sid)) serviceToMaster.set(sid, mid);
            }
        }

        // Ищем хотя бы одну подходящую запись
        return active.some(booking => {
            // Читаем номер заказанной услуги
            const sid = Number(booking.serviceId ?? booking.ServiceId);
            // Сравниваем исполнителя с открытым мастером
            return serviceToMaster.get(sid) === masterId;
        });
    }

    // Обновляем заголовок и среднюю оценку после изменения списка
    function updateSummary(reviews) {
        // Находим сводку оценок под именем мастера
        const ratingEl = document.getElementById("master-rating-summary");
        // Берём заголовок для счётчика отзывов
        const title = document.getElementById("master-reviews-title");
        // Показываем общее количество отзывов
        if (title) title.textContent = "Отзывы (" + reviews.length + ")";
        // Пропускаем расчёт при отсутствии поля рейтинга
        if (!ratingEl) return;

        // Убираем прежние звёзды и подпись
        ratingEl.replaceChildren();
        // Готовим текстовую оценку
        const label = document.createElement("span");
        // При пустом списке среднее вычислять нельзя
        if (!reviews.length) {
            // Сообщаем об отсутствии оценок
            label.textContent = "Пока нет оценок";
        // Для непустого списка вычисляем средний балл
        } else {
            // Суммируем баллы и делим на количество отзывов
            const rating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
            // Создаём строку звёзд
            const stars = document.createElement("b");
            // Округляем среднее для целых звёзд
            const filled = Math.round(rating);
            // Дополняем закрашенные звёзды до пяти пустыми
            stars.textContent = "★".repeat(filled) + "☆".repeat(5 - filled);
            // Скрываем декоративные звёзды от экранного диктора
            stars.setAttribute("aria-hidden", "true");
            // Выводим более точную оценку рядом с числом отзывов
            label.textContent = rating.toFixed(1) + " / 5 · " + reviews.length + " отзывов";
            // Вставляем звёзды перед подписью
            ratingEl.appendChild(stars);
        }
        // Добавляем текст даже при отсутствии оценок
        ratingEl.appendChild(label);
    }

    // Выводим отзывы выбранного мастера
    function renderList(list, reviews) {
        // Очищаем предыдущую выдачу
        list.replaceChildren();
        // Проверяем, оставляли ли отзывы
        if (!reviews.length) {
            // Создаём место для подсказки
            const empty = document.createElement("p");
            // Выбираем оформление пустого списка
            empty.className = "review-empty";
            // Сообщаем, что можно стать первым автором
            empty.textContent = "Отзывов пока нет. Станьте первым!";
            // Вставляем подсказку вместо карточек
            list.appendChild(empty);
        }
        // Обрабатываем отзывы по одному
        for (const review of reviews) {
            // Создаём отдельную карточку отзыва
            const card = document.createElement("article");
            // Применяем оформление отзыва
            card.className = "master-review";
            // Готовим элементы для автора, даты, оценки и текста
            card.innerHTML = '<div class="master-review-top"><span class="master-review-name"></span><time class="master-review-date"></time></div><div class="master-review-stars"></div><p class="master-review-text"></p>';
            // textContent не позволяет выполнить HTML, введённый в отзыве.
            card.querySelector(".master-review-name").textContent = review.clientName;
            // Находим элемент даты публикации
            const date = card.querySelector("time");
            // Сохраняем дату в формате для браузера
            date.dateTime = review.createdAt;
            // Показываем читателю привычную русскую дату
            date.textContent = new Date(review.createdAt).toLocaleDateString("ru-RU");
            // Ограничиваем число звёзд диапазоном от нуля до пяти
            const stars = Math.max(0, Math.min(5, Number(review.rating) || 0));
            // Берём строку звёзд этого автора
            const starEl = card.querySelector(".master-review-stars");
            // Выводим заполненные и пустые звёзды
            starEl.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
            // Дублируем балл словами для экранного диктора
            starEl.setAttribute("aria-label", "Оценка " + stars + " из 5");
            // Показываем комментарий как текст без обработки HTML
            card.querySelector(".master-review-text").textContent = review.text;
            // Добавляем готовую карточку в список
            list.appendChild(card);
        }
        // Пересчитываем рейтинг по показанным отзывам
        updateSummary(reviews);
    }

    // Подгружаем отзывы для одной анкеты
    async function loadReviews(master, list) {
        // Запрашиваем свежую версию списка
        const response = await fetch(reviewUrl(master), { cache: "no-store" });
        // Сообщаем о сбое получения отзывов
        if (!response.ok) throw new Error("Не удалось загрузить отзывы.");
        // Читаем массив из ответа
        const reviews = await response.json();
        // Показываем отзывы и среднюю оценку
        renderList(list, reviews);
        // Сохраняем список для добавления новых отзывов
        return reviews;
    }

    // Готовим форму для пользователя с подтверждённым визитом
    function renderForm(container, master, user, onAdded) {
        // Размещаем имя автора, пять вариантов оценки, поле текста и кнопку
        container.innerHTML = `
            <form class="review-form">
                <div class="review-form-heading">
                    <strong>Оставить отзыв</strong>
                    <span class="review-author"></span>
                </div>
                <fieldset class="review-rating-field">
                    <legend>Ваша оценка</legend>
                    <div class="review-star-picker" role="radiogroup" aria-label="Ваша оценка">
                        ${[1, 2, 3, 4, 5].map(n => `
                            <label class="review-star">
                                <input type="radio" name="rating" value="${n}" required aria-label="${n} из 5">
                                <span aria-hidden="true">☆</span>
                            </label>`).join("")}
                    </div>
                </fieldset>
                <label class="review-text-label">Ваш отзыв
                    <textarea name="text" rows="4" maxlength="1000" required placeholder="Расскажите о своём опыте…"></textarea>
                </label>
                <div class="review-form-footer">
                    <span class="review-feedback" role="status" aria-live="polite"></span>
                    <button class="master-booking-submit review-submit" type="submit">Опубликовать отзыв</button>
                </div>
            </form>`;

        // Находим созданную форму публикации
        const form = container.querySelector("form");
        // Подписываем отзыв именем подтверждённого клиента
        form.querySelector(".review-author").textContent = "Отзыв от имени: " + user.name;
        // Здесь будем показывать результат отправки
        const feedback = form.querySelector(".review-feedback");
        // Получаем кнопку публикации
        const button = form.querySelector("button");
        // Собираем варианты оценки от одного до пяти
        const options = [...form.querySelectorAll("input[name=rating]")];
        // Обновляем звёзды по выбранному баллу
        function paintStars() {
            // Берём оценку из отмеченной кнопки или ноль
            const value = Number(options.find(input => input.checked)?.value || 0);
            // Проверяем положение каждой звезды
            options.forEach(input => {
                // Закрашиваем звёзды до выбранной включительно
                input.nextElementSibling.textContent = Number(input.value) <= value ? "★" : "☆";
            });
        }
        // Перерисовываем шкалу при изменении выбора
        options.forEach(input => input.addEventListener("change", paintStars));

        // Начинаем проверку перед публикацией
        form.addEventListener("submit", async event => {
            // Отменяем стандартное действие браузера, чтобы обработать событие на странице
            event.preventDefault();
            // Пропускаем повторную отправку
            if (button.disabled) return;
            // Считываем содержимое формы отзыва
            const data = new FormData(form);
            // Переводим выбранный балл в число
            const rating = Number(data.get("rating"));
            // Убираем пробелы по краям комментария
            const text = String(data.get("text") || "").trim();
            // Убеждаемся, что заполнены обе части отзыва
            if (!rating || !text) {
                // Просим добавить пропущенные данные
                feedback.textContent = "Выберите оценку и напишите отзыв.";
                // Выделяем предупреждение у формы
                feedback.classList.add("review-error");
                // Выходим из обработчика
                return;
            }
            // Не даём отправить отзыв дважды
            button.disabled = true;
            // Показываем ход публикации
            feedback.textContent = "Публикуем…";
            // Сбрасываем оформление последней ошибки
            feedback.classList.remove("review-error");
            // При ошибке переходим к обработчику catch
            try {
                // Отправляем оценку и текст для выбранного мастера.
                const response = await fetch(reviewUrl(master), {
                    // Способ обращения к серверу
                    method: "POST",
                    // Передаём формат данных в заголовках
                    headers: { "Content-Type": "application/json" },
                    // Собираем содержимое запроса
                    body: JSON.stringify({ rating, text, expectedUserId: user.id })
                });
                // Проверяем, не закончился ли сеанс
                if (response.status === 401) {
                    // Предлагаем подтвердить аккаунт
                    showGate(container, master, "Сеанс закончился. Войдите снова, чтобы оставить отзыв.");
                    // Выходим из обработчика
                    return;
                }
                // Обрабатываем отказ в праве оставить отзыв
                if (response.status === 403) {
                    // Читаем основание отказа при наличии ответа
                    const body = await response.json().catch(() => ({}));
                    // Показываем условия публикации
                    showBookingGate(container, body.message || "Отзыв можно оставить после записи к этому мастеру.");
                    // Выходим из обработчика
                    return;
                }
                // Обрабатываем остальные ошибки отправки
                if (!response.ok) {
                    // Пробуем разобрать пояснение в формате JSON
                    const body = await response.json().catch(() => ({}));
                    // Передаём причину в блок под формой
                    throw new Error(body.message || "Не удалось опубликовать отзыв. Попробуйте ещё раз.");
                }

                // Получаем отзыв с присвоенным номером
                const saved = await response.json();
                // Очищаем поля после публикации
                form.reset();
                // Возвращаем звёзды в исходный вид
                paintStars();
                // Подтверждаем публикацию
                feedback.textContent = "Отзыв опубликован!";
                // Ждём обновления списка на странице
                await onAdded(saved);
            // Обрабатываем ошибку предыдущей операции
            } catch (error) {
                // Показываем сообщение об ошибке запроса
                feedback.textContent = error.message;
                // Подсвечиваем ошибку отправки
                feedback.classList.add("review-error");
            // Выполняем очистку при любом результате запроса
            } finally {
                // Снова разрешаем отправку
                button.disabled = false;
            }
        });
    }

    // Подключаем список отзывов и проверяем возможность публикации
    async function initProfile(master) {
        // Находим место для редактора или приглашения войти
        const container = document.getElementById("review-form-container");
        // Получаем блок опубликованных отзывов
        const list = document.getElementById("master-reviews-list");
        // Нужны оба блока для списка и формы
        if (!container || !list) return;

        // Оставляем место для загруженных отзывов
        let reviews;
        // При ошибке переходим к обработчику catch
        try {
            // Сначала показываем уже опубликованные отзывы
            reviews = await loadReviews(master, list);
        // Обрабатываем сбой получения списка
        } catch {
            // Сообщаем об ошибке в области отзывов
            list.innerHTML = '<p class="review-empty review-error">Не удалось загрузить отзывы. Обновите страницу позже.</p>';
            // При сбое загрузки обновляем подпись рейтинга
            document.getElementById("master-rating-summary").textContent = "Рейтинг недоступен";
            // Выходим из обработчика
            return;
        }

        // Читаем аккаунт, который видит страница
        const current = window.ClearBeautyAuth && ClearBeautyAuth.getCurrentUser();
        // Гостю доступно только чтение
        if (!current) {
            // Приглашаем войти для публикации
            showGate(container, master, "Чтобы оставить отзыв, войдите в свой аккаунт.");
            // Выходим из обработчика
            return;
        }
        // Проверяем встроенную роль администратора
        if (current.role === "admin") {
            // Предлагаем использовать клиентский аккаунт
            showGate(container, master, "Для публикации отзыва войдите в обычный аккаунт.");
            // Выходим из обработчика
            return;
        }

        // При ошибке переходим к обработчику catch
        try {
            // Проверка настоящей серверной сессии, а не только localStorage.
            const response = await fetch("/api/auth/me", { cache: "no-store" });
            // Проверяем подтверждение входа
            if (!response.ok) {
                // При отказе показываем ссылку на вход
                showGate(container, master, "Подтвердите вход в аккаунт, чтобы оставить отзыв.");
                // Выходим из обработчика
                return;
            }
            // Получаем подтверждённую запись пользователя
            const verifiedUser = await response.json();
            // Сравниваем номер на сервере с номером в браузере
            if (String(verifiedUser.id) !== String(current.id)) {
                // При расхождении просим повторить вход
                showGate(container, master, "Подтвердите вход в свой аккаунт.");
                // Выходим из обработчика
                return;
            }
            // Распознаём анкету, существующую только на устройстве
            if (String(master.id).startsWith("local-") && String(master.id) === `local-${verifiedUser.id}`) {
                // Объясняем, что отзыв требует карточки из базы
                showBookingGate(container, "Нельзя оставить отзыв самому себе.");
                // Выходим из обработчика
                return;
            }
            // Ищем визит подтверждённого клиента к мастеру
            const visited = await hasVisitedMaster(verifiedUser.id, master);
            // Проверяем результат поиска
            if (!visited) {
                // Объясняем, после какого визита доступна форма
                showBookingGate(container, "Отзыв можно оставить после записи к этому мастеру.");
                // Выходим из обработчика
                return;
            }
            // Открываем редактор и задаём действия после отправки
            renderForm(container, master, verifiedUser, async saved => {
                // Сразу показываем сохранённый сервером отзыв, затем обновляем данные.
                reviews = [saved, ...reviews];
                // Сразу обновляем рейтинг и список на экране
                renderList(list, reviews);
                // Сверяем список с сервером после публикации
                try { reviews = await loadReviews(master, list); } catch { /* уже отображён сохранённый отзыв */ }
            });
        // Обрабатываем сбой при проверке прав
        } catch {
            // Предлагаем заново подтвердить вход
            showGate(container, master, "Не удалось проверить вход. Попробуйте войти снова.");
        }
    }

    // Открываем каталогу сводку рейтингов, а анкете раздел отзывов
    return { getSummary, applySummary, initProfile };
})();
