// Подключаем панель после загрузки формы и списка
﻿document.addEventListener('DOMContentLoaded', () => {
    // Используем общий адрес для запросов мастеров
    const API_URL = '/api/Masters';
    // Запоминаем ключ дополнительных полей в браузере
    const STORAGE_KEY = 'clearBeautyAdminMasters';

    // Находим общую форму создания и правки анкет
    const form = document.getElementById('masterForm');
    // Здесь будет список доступных мастеров
    const listContainer = document.getElementById('mastersList');
    // Получаем счётчик карточек
    const countBadge = document.getElementById('countBadge');
    // Находим ссылки навигации по панели
    const menuButtons = document.querySelectorAll('.admin-menu-item');

    // Скрытое поле хранит номер редактируемой карточки
    const masterIdInput = document.getElementById('masterId');
    // Здесь сохраняем ссылку после отправки файла
    const masterPhotoUrlInput = document.getElementById('masterPhotoUrl');
    // Берём поле имени для карточки
    const masterNameInput = document.getElementById('masterName');
    // Принимаем название места работы
    const masterSalonNameInput = document.getElementById('masterSalonName');
    // Находим выпадающий список категорий
    const masterCategorySelect = document.getElementById('masterCategory');
    // Получаем поле подробной специализации
    const masterSpecInput = document.getElementById('masterRole') || document.getElementById('masterSpecialization');
    // Берём стоимость первой услуги
    const masterPriceInput = document.getElementById('masterPrice');
    // Находим варианты оценки
    const masterRatingSelect = document.getElementById('masterRating');
    // Здесь администратор указывает контактный телефон
    const masterPhoneInput = document.getElementById('masterPhone');
    // Получаем поле района для каталога
    const masterDistrictInput = document.getElementById('masterDistrict');
    // Находим отдельный ввод улицы
    const masterStreetInput = document.getElementById('masterStreet');
    // Подключаем поле номера дома
    const masterHouseInput = document.getElementById('masterHouse');
    // Находим полную строку для старых адресов
    const masterAddressInput = document.getElementById('masterAddress');
    // Здесь будет пример адреса после сохранения
    const addressPreviewEl = document.getElementById('addressPreview');
    // Получаем выбор фотографии на устройстве
    const masterPhotoFileInput = document.getElementById('masterPhotoFile');
    // Здесь показываем миниатюру перед отправкой
    const masterPhotoPreviewEl = document.getElementById('masterPhotoPreview');
    // Находим строку состояния загрузки фото
    const photoStatusEl = document.getElementById('photoStatus');
    // Подключаем описание опыта и услуг
    const masterDescriptionInput = document.getElementById('masterDescription');
    // Заголовок будет меняться при правке
    const formTitleEl = document.getElementById('masterFormTitle');
    // Находим кнопку сохранения по номеру или типу
    const submitBtn = document.getElementById('saveMasterBtn') || form?.querySelector('button[type="submit"]');
    // Получаем кнопку выхода из редактора
    const cancelEditBtn = document.getElementById('cancelEditMasterBtn');
    // Готовим место для результата отправки
    const formStatusEl = document.getElementById('formStatus');

    // Сохраняем исходную подпись кнопки для выхода из редактирования
    const defaultSubmitText = submitBtn ? submitBtn.textContent : 'Добавить мастера';
    // Запоминаем заголовок формы создания
    const defaultFormTitle = formTitleEl ? formTitleEl.textContent : 'Новый мастер или салон';

    // Храним карточки, которые видит администратор
    let masters = [];
    // Отслеживаем незавершённую загрузку фото
    let isUploadingPhoto = false;
    // До выбора мастера удалять нечего
    let pendingDeleteId = null;

    // Находим окно подтверждения удаления
    const deleteModal = document.getElementById('adminDeleteModal');
    // В этот блок подставим имя удаляемого мастера
    const deleteMessage = document.getElementById('adminDeleteMessage');
    // Получаем кнопку окончательного удаления
    const deleteConfirmBtn = document.getElementById('adminDeleteConfirmBtn');

    // Запрашиваем подтверждение удаления
    function openDeleteModal(id, label) {
        // Запоминаем номер до ответа администратора
        pendingDeleteId = id;
        // Проверяем наличие подписи подтверждения
        if (deleteMessage) {
            // Указываем выбранного мастера в вопросе
            deleteMessage.textContent = `Удалить мастера «${label}»? Это действие нельзя отменить.`;
        }
        // Открываем окно подтверждения
        if (deleteModal) deleteModal.hidden = false;
    }

    // Сбрасываем ожидающее удаление
    function closeDeleteModal() {
        // Забываем номер отменённого действия
        pendingDeleteId = null;
        // Убираем окно с экрана
        if (deleteModal) deleteModal.hidden = true;
    }

    // Обрабатываем удаление по номеру карточки
    async function deleteMasterById(id) {
        // При ошибке переходим к обработчику catch
        try {
            // Даже при сбое запроса карточка исчезнет из списка в этом браузере.
            await fetch(`${API_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' });
        // Даже при ошибке сети переходим к очистке браузера
        } catch {
            // Игнорируем ошибку, если DELETE ещё не реализован
        }

        // Проверяем, редактируется ли удаляемая анкета
        if (masterIdInput && String(masterIdInput.value) === String(id)) {
            // Очищаем форму этой анкеты
            resetMasterForm();
        }

        // Исключаем мастера из списка на странице
        masters = masters.filter(m => String(m.id) !== String(id));
        // Загружаем локальные дополнения всех анкет
        const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        // Убираем данные выбранного мастера
        delete savedMetaMap[id];
        // Записываем оставшиеся дополнения в браузер
        localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

        // Перестраиваем список без удалённой карточки
        renderMasters();
    }

    // Ищем все способы закрыть окно без удаления
    deleteModal?.querySelectorAll('[data-admin-delete-cancel]').forEach(el => {
        // Закрываем подтверждение по кнопкам отмены
        el.addEventListener('click', closeDeleteModal);
    });

    // Ждём явного подтверждения удаления
    deleteConfirmBtn?.addEventListener('click', async () => {
        // Копируем номер до закрытия окна
        const id = pendingDeleteId;
        // Без выбранного номера удаление пропускаем
        if (!id) return;
        // Закрываем вопрос перед началом запроса
        closeDeleteModal();
        // Передаём сохранённый номер на удаление
        await deleteMasterById(id);
    });

    // Подключаем закрытие с клавиатуры
    document.addEventListener('keydown', event => {
        // Реагируем на Escape только при открытом окне
        if (event.key === 'Escape' && deleteModal && !deleteModal.hidden) {
            // Сбрасываем выбор и скрываем подтверждение
            closeDeleteModal();
        }
    });

    // Подключаем каждый пункт бокового меню
    menuButtons.forEach(btn => {
        // По нажатию выбираем раздел панели
        btn.addEventListener('click', () => {
            // Снимаем отметку с прежнего пункта
            menuButtons.forEach(b => b.classList.remove('active'));
            // Выделяем нажатый пункт
            btn.classList.add('active');
            // Читаем адрес раздела из разметки
            const targetId = btn.getAttribute('data-target');
            // Находим раздел по адресу выбранного пункта меню
            const targetEl = document.getElementById(targetId);
            // Проверяем наличие раздела на странице
            if (targetEl) {
                // Плавно прокручиваем страницу до него
                targetEl.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    // Экранируем текст для разметки карточки
    function escapeHtml(value) {
        // Заменяем пустое значение строкой перед обработкой
        return String(value ?? '')
            // Сначала заменяем амперсанд, чтобы сохранить последующие HTML-коды
            .replaceAll('&', '&amp;')
            // Экранируем начало тега
            .replaceAll('<', '&lt;')
            // Показываем закрывающую угловую скобку как текст
            .replaceAll(">", '&gt;')
            // Экранируем двойные кавычки внутри атрибута
            .replaceAll('"', '&quot;')
            // Экранируем одинарные кавычки
            .replaceAll("'", '&#39;');
    }

    // Убираем обозначение улицы перед сборкой адреса
    function cleanStreet(street) {
        // Очищаем начало названия и лишние пробелы
        return String(street ?? '')
            // Убираем приставку в начале адресного поля
            .replace(/^(ул\.?|улица)\s+/i, '')
            // Очищаем края строки перед разделением адреса
            .trim();
    }

    // Выделяем номер дома без приставки
    function cleanHouse(house) {
        // Приводим номер к строке и удаляем обозначение дома
        return String(house ?? '')
            // Убираем приставку в начале адресного поля
            .replace(/^(д\.?|дом)\s*/i, '')
            // Убираем пробелы вокруг номера дома
            .trim();
    }

    // Собираем адрес в едином виде
    function formatStandardAddress(street, house, fallbackAddress = '') {
        // Подготавливаем название улицы
        const s = cleanStreet(street);
        // Убираем повторные обозначения дома
        const h = cleanHouse(house);

        // Используем отдельно заполненную улицу в первую очередь
        if (s) {
            // Добавляем номер дома только при его наличии
            return h ? `Ул. ${s}, д. ${h}` : `Ул. ${s}`;
        }

        // Если улица отдельно не заполнена, берём готовый адрес
        const raw = String(fallbackAddress ?? '').trim();
        // При отсутствии обоих вариантов оставляем строку пустой
        if (!raw) return '';

        // Убираем имеющуюся приставку улицы
        const normalized = raw.replace(/^(ул\.?|улица)\s+/i, '').trim();
        // Добавляем одну стандартную приставку
        return normalized ? `Ул. ${normalized}` : '';
    }

    // Разбиваем старую адресную строку для редактора
    function parseAddress(fullAddress) {
        // Для пустого адреса возвращаем два пустых поля
        if (!fullAddress) return { street: '', house: '' };

        // Убираем обозначение улицы перед разбором
        const withoutStreetWord = String(fullAddress)
            // Убираем приставку в начале адресного поля
            .replace(/^(ул\.?|улица)\s+/i, '')
            // Удаляем пробелы по краям названия улицы
            .trim();

        // Разделяем улицу и дом по границе частей адреса
        const parts = withoutStreetWord.split(/,\s*(?:д\.?|дом)\s*/i);
        // Передаём обе части в разные поля формы
        return {
            // Отдельное название улицы
            street: cleanStreet(parts[0] || ''),
            // Номер дома в адресе
            house: cleanHouse(parts[1] || '')
        };
    }

    // Обновляем образец адреса при вводе
    function updateAddressPreview() {
        // Применяем те же правила, что при сохранении
        const formatted = formatStandardAddress(
            // Берём текущую улицу
            masterStreetInput?.value,
            // Подставляем номер дома
            masterHouseInput?.value,
            // Учитываем полную строку из старой анкеты
            masterAddressInput?.value
        );

        // Проверяем наличие области примера
        if (addressPreviewEl) {
            // Выбираем готовый адрес или подсказку
            addressPreviewEl.textContent = formatted
                // Показываем итоговую запись адреса
                ? `Итоговый формат: ${formatted}`
                // Для пустого адреса показываем подсказку
                : 'Итоговый формат: не указан';
        }
    }

    // Меняем текст и оформление сообщения формы
    function setStatus(message, type = '') {
        // Пропускаем отсутствующий блок состояния
        if (!formStatusEl) return;
        // Вставляем сообщение обычным текстом
        formStatusEl.textContent = message;
        // Выбираем стиль результата по типу сообщения
        formStatusEl.className = `status-msg ${type}`.trim();
    }

    // Показываем выбранное фото и подпись к нему
    function setPhotoPreview(url, statusText = '') {
        // Очищаем пробелы вокруг ссылки
        const cleanUrl = String(url ?? '').trim();
        // Проверяем наличие изображения в форме
        if (masterPhotoPreviewEl) {
            // Различаем установленное и отсутствующее фото
            if (cleanUrl) {
                // Указываем путь для загрузки снимка
                masterPhotoPreviewEl.src = cleanUrl;
                // Снимаем признак скрытого элемента
                masterPhotoPreviewEl.hidden = false;
                // Восстанавливаем отображение фотографии
                masterPhotoPreviewEl.style.display = 'block';
            // При очистке ссылки убираем фото
            } else {
                // Удаляем предыдущий путь при очистке
                masterPhotoPreviewEl.removeAttribute('src');
                // Скрываем пустой элемент фото
                masterPhotoPreviewEl.hidden = true;
                // Освобождаем место под ним
                masterPhotoPreviewEl.style.display = 'none';
            }
        }

        // Уточняем, есть ли подпись под фото
        if (photoStatusEl) {
            // Обновляем подсказку о состоянии снимка
            photoStatusEl.textContent = statusText || (cleanUrl ? 'Фото прикреплено' : 'Фото не выбрано');
        }
    }

    // Определяем начальную цену по прайсу
    function getMinPriceFromServices(services) {
        // Без списка услуг минимальная цена неизвестна
        if (!Array.isArray(services) || services.length === 0) return 0;
        // Собираем только положительные числовые цены
        const prices = services
            // Преобразуем элементы списка для следующего шага
            .map(s => Number(s.price ?? s.Price ?? 0))
            // Оставляем только подходящие значения
            .filter(p => p > 0);
        // Берём самую низкую из подходящих цен
        return prices.length ? Math.min(...prices) : 0;
    }

    // Ищем название места работы
    function resolveSalonName(raw, extraMeta = {}) {
        // Проверяем разные варианты имени поля и данные браузера
        const direct = raw.salonName ?? raw.SalonName ?? raw.salon ?? raw.Salon ?? extraMeta.salonName ?? '';
        // Убираем пробелы вокруг названия
        return String(direct).trim();
    }

    // Приводим карточки из разных источников к единому виду
    function normalizeMaster(raw, extraMeta = {}) {
        // Учитываем разный регистр поля услуг
        const services = raw.services ?? raw.Services ?? [];
        // Рассчитываем цену по предлагаемым услугам
        const minServicePrice = getMinPriceFromServices(services);
        // Выбираем исходный адрес анкеты
        const rawAddress = raw.address ?? raw.Address ?? extraMeta.address ?? '';
        // Собираем адрес по общему шаблону
        const formattedAddress = formatStandardAddress(
            // Учитываем улицу из браузера
            extraMeta.street,
            // Добавляем сохранённый номер дома
            extraMeta.house,
            // Исходная строка адреса
            rawAddress
        // Если адрес собрать не удалось, сохраняем исходный вариант
        ) || rawAddress;

        // Получаем название салона для строки списка
        const salonName = resolveSalonName(raw, extraMeta);

        // Собираем поля формы и карточки в одном объекте
        return {
            // Номер записи
            id: raw.id ?? raw.Id ?? Date.now() + Math.random(),
            // Имя для показа на странице
            name: raw.name ?? raw.Name ?? extraMeta.name ?? 'Без имени',
            // Название салона для карточки
            salonName,
            // Признак салона в каталоге
            isSalon: Boolean(salonName),
            // Основное направление работы
            specialization: raw.specialization ?? raw.Specialization ?? extraMeta.specialization ?? 'Специалист',
            // Телефон для связи
            phone: raw.phone ?? raw.Phone ?? extraMeta.phone ?? '',
            // Район для поиска на карте
            district: raw.district ?? raw.District ?? extraMeta.district ?? '',
            // Адрес приёма клиентов
            address: formattedAddress,
            // Рассказ мастера о себе
            description: raw.description ?? raw.Description ?? extraMeta.description ?? '',
            // Ссылка на фотографию мастера
            photoUrl: raw.photoUrl ?? raw.PhotoUrl ?? extraMeta.photoUrl ?? '',
            // Стоимость услуги в рублях
            price: Number(extraMeta.price ?? minServicePrice ?? 0),
            // Группа услуг каталога
            category: extraMeta.category ?? (raw.specialization ?? raw.Specialization ?? 'Услуги'),
            // Оценка мастера для каталога
            rating: extraMeta.rating ?? '5.0'
        };
    }

    // Загружаем фотографию отдельно от остальных данных
    async function uploadMasterPhoto(file) {
        // Создаём форму для отправки файла
        const formData = new FormData();
        // Имя file должно совпадать с параметром сервера
        formData.append('file', file);

        // Отмечаем начало передачи файла
        isUploadingPhoto = true;
        // Пока фото загружается, блокируем сохранение, чтобы в форму попал новый адрес снимка.
        if (submitBtn) submitBtn.disabled = true;
        // Показываем прежнее фото с сообщением о ходе загрузки
        setPhotoPreview(masterPhotoUrlInput?.value, 'Загрузка фото...');

        // При ошибке переходим к обработчику catch
        try {
            // Отправляем файл в обработчик фотографий мастеров
            const response = await fetch(`${API_URL}/upload-photo`, {
                // Способ обращения к серверу
                method: 'POST',
                // Собираем содержимое запроса
                body: formData
            });

            // При пустом ответе оставляем объект без ссылки
            const data = await response.json().catch(() => ({}));
            // Для успеха нужны и подтверждение, и путь к картинке
            if (!response.ok || !data.photoUrl) {
                // Передаём форме причину сбоя загрузки
                throw new Error(data.message || 'Не удалось загрузить фото');
            }

            // Проверяем, куда сохранить путь
            if (masterPhotoUrlInput) {
                // Подставляем полученную ссылку в анкету
                masterPhotoUrlInput.value = data.photoUrl;
            }
            // Показываем загруженный снимок
            setPhotoPreview(data.photoUrl, 'Фото загружено');
            // Убираем предыдущие предупреждения
            setStatus('', '');
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Сбрасываем неудачный выбор файла
            if (masterPhotoFileInput) masterPhotoFileInput.value = '';
            // Восстанавливаем доступный снимок
            setPhotoPreview(masterPhotoUrlInput?.value, 'Ошибка загрузки фото');
            // Выводим причину ошибки загрузки
            setStatus(err.message || 'Ошибка при загрузке фото', 'error');
        // Выполняем очистку при любом результате запроса
        } finally {
            // Отмечаем завершение передачи
            isUploadingPhoto = false;
            // Снова разрешаем сохранить анкету
            if (submitBtn) submitBtn.disabled = false;
        }
    }

    // Возвращаем форму в режим добавления мастера
    function resetMasterForm() {
        // Восстанавливаем исходные значения полей
        form?.reset();
        // Убираем номер редактируемого мастера
        if (masterIdInput) masterIdInput.value = '';
        // Очищаем ссылку на его фото
        if (masterPhotoUrlInput) masterPhotoUrlInput.value = '';
        // Отменяем выбор файла
        if (masterPhotoFileInput) masterPhotoFileInput.value = '';
        // Сбрасываем прежний адрес
        if (masterAddressInput) masterAddressInput.value = '';
        // Очищаем название салона
        if (masterSalonNameInput) masterSalonNameInput.value = '';

        // Возвращаем заголовок добавления
        if (formTitleEl) formTitleEl.textContent = defaultFormTitle;
        // Восстанавливаем первоначальную подпись кнопки
        if (submitBtn) submitBtn.textContent = defaultSubmitText;
        // Проверяем наличие отмены правок
        if (cancelEditBtn) {
            // Убираем кнопку отмены редактирования
            cancelEditBtn.hidden = true;
            // Скрываем её также через стили страницы
            cancelEditBtn.style.display = 'none';
        }

        // Очищаем миниатюру и её подпись
        setPhotoPreview('', 'Фото не выбрано');
        // Пересчитываем пример пустого адреса
        updateAddressPreview();
        // Снимаем сообщение о прошлой операции
        setStatus('', '');
    }

    // Открываем выбранную карточку для правки
    window.startEditMaster = function (id) {
        // Ищем мастера по номеру из списка
        const master = masters.find(m => String(m.id) === String(id));
        // При устаревшем номере оставляем форму без изменений
        if (!master) return;

        // По этому номеру при сохранении выберем обновление
        if (masterIdInput) masterIdInput.value = master.id;
        // Подставляем имя мастера
        if (masterNameInput) masterNameInput.value = master.name || '';
        // Заполняем место работы
        if (masterSalonNameInput) masterSalonNameInput.value = (master.salonName || '').trim();

        // Проверяем доступность выбора категории
        if (masterCategorySelect) {
            // Сверяем категорию с вариантами в форме
            const hasOption = Array.from(masterCategorySelect.options).some(opt => opt.value === master.category);
            // Устанавливаем доступный вариант
            if (hasOption) masterCategorySelect.value = master.category;
        }
        // Переносим специализацию в редактор
        if (masterSpecInput) masterSpecInput.value = master.specialization || '';
        // Подставляем известную стоимость
        if (masterPriceInput && master.price > 0) masterPriceInput.value = master.price;
        // Восстанавливаем сохранённую оценку
        if (masterRatingSelect && master.rating) masterRatingSelect.value = String(master.rating);
        // Вставляем контактный номер
        if (masterPhoneInput) masterPhoneInput.value = master.phone || '';
        // Заполняем район работы
        if (masterDistrictInput) masterDistrictInput.value = master.district || '';
        // Копируем описание анкеты
        if (masterDescriptionInput) masterDescriptionInput.value = master.description || '';
        // Запоминаем путь к текущему снимку
        if (masterPhotoUrlInput) masterPhotoUrlInput.value = master.photoUrl || '';
        // Убираем выбранный ранее файл другого мастера
        if (masterPhotoFileInput) masterPhotoFileInput.value = '';

        // Разделяем старый адрес на два поля
        const { street, house } = parseAddress(master.address);
        // Заполняем улицу
        if (masterStreetInput) masterStreetInput.value = street;
        // Подставляем номер дома
        if (masterHouseInput) masterHouseInput.value = house;
        // Оставляем полный адрес как запасной вариант
        if (masterAddressInput) masterAddressInput.value = master.address || '';
        // Показываем, как будет выглядеть адрес
        updateAddressPreview();

        // Восстанавливаем иллюстрацию карточки
        setPhotoPreview(
            // Передаём ссылку или пустую строку
            master.photoUrl || '',
            // Поясняем наличие текущего снимка
            master.photoUrl ? 'Текущее фото мастера' : 'Фото не добавлено'
        );

        // Показываем режим редактирования в заголовке
        if (formTitleEl) formTitleEl.textContent = `Редактировать мастера: ${master.name}`;
        // Меняем подпись основной кнопки
        if (submitBtn) submitBtn.textContent = 'Сохранить изменения';
        // Проверяем наличие кнопки возврата
        if (cancelEditBtn) {
            // Разрешаем отменить изменения
            cancelEditBtn.hidden = false;
            // Возвращаем кнопку в ряд действий
            cancelEditBtn.style.display = 'inline-flex';
        }

        // Уточняем номер открытой карточки
        setStatus(`Редактирование карточки #${master.id}`, '');
        // Прокручиваем страницу к заполненной форме
        form?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // Получаем список для административной панели
    async function loadMasters() {
        // Загружаем поля, сохранённые на этом устройстве
        const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');

        // При ошибке переходим к обработчику catch
        try {
            // Дополняем карточки с сервера данными из браузера. При ошибке показываем только сохранённые здесь карточки.
            const response = await fetch(API_URL);
            // При отказе переходим к локальному списку
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            // Разбираем данные мастеров
            const data = await response.json();
            // Для неизвестного формата подставляем пустой список
            const list = Array.isArray(data) ? data : (data.items || data.data || []);

            // Готовим карточки по одной
            masters = list.map(item => {
                // Читаем номер независимо от регистра поля
                const id = item.id ?? item.Id;
                // Находим дополнения именно для этого номера
                return normalizeMaster(item, savedMetaMap[id] || {});
            });
        // Если сервер недоступен, используем данные браузера
        } catch {
            // Собираем карточки только из локальных записей
            masters = Object.values(savedMetaMap).map(m => normalizeMaster(m, m));
        }

        // Показываем собранный список
        renderMasters();
    }

    // Обновляем административный список и счётчик
    function renderMasters() {
        // Удаляем ранее выведенные строки
        listContainer.innerHTML = '';
        // Показываем общее количество анкет
        if (countBadge) countBadge.textContent = masters.length;

        // Учитываем отсутствие добавленных мастеров
        if (masters.length === 0) {
            // Выводим подсказку вместо списка
            listContainer.innerHTML = '<p style="color: var(--text-muted); font-size: 14px;">Пока нет мастеров в списке.</p>';
            // Выходим из обработчика
            return;
        }

        // Готовим отдельную строку для каждого мастера
        masters.forEach(master => {
            // Берём первые буквы имени для замены отсутствующего фото
            const initials = master.name
                // Делим имя на слова по пробелам
                .split(' ')
                // Оставляем только подходящие значения
                .filter(Boolean)
                // Преобразуем элементы списка для следующего шага
                .map(n => n[0])
                // Соединяем первые буквы без разделителей
                .join('')
                // Оставляем до двух инициалов
                .substring(0, 2)
                // При пустом имени используем букву М
                .toUpperCase() || 'М';

            // Соединяем район и адрес без пустых частей
            const locationText = [master.district, master.address].filter(Boolean).join(', ');
            // Показываем положительную цену или подпись о её отсутствии
            const priceText = master.price > 0 ? `от ${master.price} ₽` : 'цена по услугам';
            // Проверяем, указано ли место работы
            const salonLabel = master.salonName
                // Добавляем название салона в строку данных
                ? ` • Салон: ${escapeHtml(master.salonName)}`
                // Пропускаем подпись для частного мастера без салона
                : '';

            // Выбираем содержимое значка мастера
            const avatarHtml = master.photoUrl
                // При наличии ссылки выводим фотографию
                ? `<img class="admin-master-badge" src="${escapeHtml(master.photoUrl)}" alt="${escapeHtml(master.name)}" style="object-fit: cover;" />`
                // Иначе размещаем инициалы
                : `<div class="admin-master-badge">${escapeHtml(initials)}</div>`;

            // Создаём контейнер строки
            const item = document.createElement('div');
            // Подключаем стили административной карточки
            item.className = 'admin-master-item';
            // Вставляем сведения о мастере и кнопки правки и удаления
            item.innerHTML = `
                <div class="admin-master-left">
                    ${avatarHtml}
                    <div class="admin-master-details">
                        <h4>${escapeHtml(master.name)}</h4>
                        <div class="admin-master-meta">
                            ${escapeHtml(master.specialization)}${salonLabel} • ${escapeHtml(priceText)} • ★ ${escapeHtml(master.rating)}
                            ${locationText ? ` • ${escapeHtml(locationText)}` : ''}
                        </div>
                        <div class="admin-tags-row">
                            <span class="admin-tag">${escapeHtml(master.category)}</span>
                            ${master.salonName ? `<span class="admin-tag">Салон: ${escapeHtml(master.salonName)}</span>` : ''}
                            ${master.phone ? `<span class="admin-tag">${escapeHtml(master.phone)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="admin-master-actions" style="display: flex; gap: 8px;">
                    <button type="button" class="admin-btn-edit" data-id="${escapeHtml(master.id)}">Редактировать</button>
                    <button type="button" class="admin-btn-delete" data-id="${escapeHtml(master.id)}">Удалить</button>
                </div>
            `;
            // Показываем готовую строку в списке
            listContainer.appendChild(item);
        });

    }

    // Один обработчик принимает клики по всем карточкам
    listContainer?.addEventListener('click', event => {
        // Проверяем нажатие на кнопку правки
        const editBtn = event.target.closest('.admin-btn-edit');
        // При выборе правки открываем форму
        if (editBtn) {
            // Берём номер прямо с нажатой кнопки
            window.startEditMaster(editBtn.getAttribute('data-id'));
            // Выходим из обработчика
            return;
        }

        // Проверяем нажатие на кнопку удаления
        const deleteBtn = event.target.closest('.admin-btn-delete');
        // Остальные клики не требуют удаления
        if (!deleteBtn) return;

        // Получаем номер удаляемой карточки
        const id = deleteBtn.getAttribute('data-id');
        // Находим имя для подтверждения
        const master = masters.find(m => String(m.id) === String(id));
        // Если имя отсутствует, используем номер
        const label = master?.name || `ID ${id}`;
        // Просим подтвердить удаление именно этого мастера
        openDeleteModal(id, label);
    });

    // Обновляем пример при вводе улицы
    masterStreetInput?.addEventListener('input', updateAddressPreview);
    // Пересобираем адрес при правке дома
    masterHouseInput?.addEventListener('input', updateAddressPreview);
    // Отслеживаем также общее поле адреса
    masterAddressInput?.addEventListener('input', updateAddressPreview);

    // Реагируем на выбор нового снимка
    masterPhotoFileInput?.addEventListener('change', async () => {
        // Берём первый файл из окна выбора
        const file = masterPhotoFileInput.files?.[0];
        // Пропускаем закрытие окна без выбора
        if (!file) return;
        // Ждём загрузки снимка перед дальнейшими действиями
        await uploadMasterPhoto(file);
    });

    // При отмене возвращаем исходное состояние формы
    cancelEditBtn?.addEventListener('click', resetMasterForm);
    // Учитываем встроенный сброс полей браузером
    form?.addEventListener('reset', () => {
        // Ждём завершения стандартного сброса
        setTimeout(() => {
            // Отвязываем форму от редактируемой карточки
            if (masterIdInput) masterIdInput.value = '';
            // Очищаем невидимое поле с фото
            if (masterPhotoUrlInput) masterPhotoUrlInput.value = '';
            // Сбрасываем прежнее место работы
            if (masterSalonNameInput) masterSalonNameInput.value = '';
            // Возвращаем подсказку о выборе изображения
            setPhotoPreview('', 'Фото не выбрано');
            // Обновляем строку собранного адреса
            updateAddressPreview();
        // Выполняем обновление после сброса полей браузером
        }, 0);
    });

    // Одна форма отвечает за создание и редактирование. По выбранному мастеру определяем, какую запись сохранить.
    form?.addEventListener('submit', async (e) => {
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        e.preventDefault();

        // Уточняем, закончилась ли отправка фото
        if (isUploadingPhoto) {
            // Просим дождаться получения ссылки
            setStatus('Дождитесь окончания загрузки фото', 'error');
            // Выходим из обработчика
            return;
        }

        // Наличие номера отличает правку от добавления
        const editingId = masterIdInput?.value?.trim() || '';
        // Убираем пробелы вокруг имени
        const name = masterNameInput?.value.trim() || '';
        // Читаем название салона
        const salonName = masterSalonNameInput?.value.trim() || '';
        // Берём категорию из списка
        const category = masterCategorySelect?.value || 'Услуги';
        // Получаем текст специализации
        const specialization = masterSpecInput?.value.trim() || category;
        // Преобразуем стоимость в число
        const price = Number(masterPriceInput?.value) || 0;
        // Считываем выбранную оценку
        const rating = masterRatingSelect?.value || '5.0';
        // Сохраняем телефон как текст
        const phone = masterPhoneInput?.value.trim() || '';
        // Читаем указанный район
        const district = masterDistrictInput?.value.trim() || '';
        // Оставляем название улицы без приставки
        const street = cleanStreet(masterStreetInput?.value || '');
        // Подготавливаем отдельный номер дома
        const house = cleanHouse(masterHouseInput?.value || '');
        // Сохраняем исходный адрес на случай пустой улицы
        const fallbackAddress = masterAddressInput?.value.trim() || '';
        // Собираем адрес для передачи серверу
        const address = formatStandardAddress(street, house, fallbackAddress);
        // Читаем описание мастера
        const description = masterDescriptionInput?.value.trim() || '';
        // Берём результат загрузки фотографии
        const photoUrl = masterPhotoUrlInput?.value.trim() || '';

        // Подготавливаем расширенные данные для этого браузера
        const meta = {
            // Имя для показа на странице
            name,
            // Название салона для карточки
            salonName,
            // Признак салона в каталоге
            isSalon: Boolean(salonName),
            // Группа услуг каталога
            category,
            // Основное направление работы
            specialization,
            // Стоимость услуги в рублях
            price,
            // Оценка мастера для каталога
            rating,
            // Телефон для связи
            phone,
            // Район для поиска на карте
            district,
            // Отдельное название улицы
            street,
            // Номер дома в адресе
            house,
            // Адрес приёма клиентов
            address,
            // Рассказ мастера о себе
            description,
            // Ссылка на фотографию мастера
            photoUrl
        };

        // Отбираем поля, которые принимает сервер
        const apiPayload = {
            // Имя для показа на странице
            Name: name,
            // Название салона для карточки
            SalonName: salonName,
            // Основное направление работы
            Specialization: specialization,
            // Телефон для связи
            Phone: phone,
            // Район для поиска на карте
            District: district,
            // Отдельное название улицы
            Street: street,
            // Номер дома в адресе
            House: house,
            // Адрес приёма клиентов
            Address: address,
            // Рассказ мастера о себе
            Description: description,
            // Ссылка на фотографию мастера
            PhotoUrl: photoUrl
        };

        // Для нового мастера сразу создаём первую услугу
        if (!editingId) {
            // В качестве названия используем категорию или специальность
            apiPayload.InitialServiceName = category;
            // Подставляем введённую стоимость
            apiPayload.InitialServicePrice = price > 0 ? price : null;
            // Задаём длительность первой услуги в минутах
            apiPayload.InitialServiceDuration = 60;
        }

        // Исключаем повторную отправку анкеты
        if (submitBtn) submitBtn.disabled = true;
        // Объясняем, создаётся или обновляется карточка
        setStatus(editingId ? 'Сохранение изменений...' : 'Добавление мастера...', '');

        // При ошибке переходим к обработчику catch
        try {
            // Если известен номер, меняем существующего мастера
            if (editingId) {
                // Готовим вариант для браузера до получения ответа
                let updated = normalizeMaster({ id: editingId, ...apiPayload }, meta);

                // При ошибке переходим к обработчику catch
                try {
                    // Отправляем изменения по адресу конкретной анкеты
                    const response = await fetch(`${API_URL}/${encodeURIComponent(editingId)}`, {
                        // Способ обращения к серверу
                        method: 'PUT',
                        // Передаём формат данных в заголовках
                        headers: { 'Content-Type': 'application/json' },
                        // Собираем содержимое запроса
                        body: JSON.stringify(apiPayload)
                    });

                    // При подтверждении используем данные из базы
                    if (response.ok) {
                        // Читаем сохранённую версию мастера
                        const savedDb = await response.json();
                        // Дополняем её полями формы
                        updated = normalizeMaster(savedDb, meta);
                    }
                // При сетевой ошибке остаётся только локальный результат
                } catch {
                    // Если сервер недоступен, обновляем локально
                }

                // Получаем сохранённые карточки браузера
                const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
                // Обновляем сведения под прежним номером
                savedMetaMap[updated.id] = { ...savedMetaMap[updated.id], ...updated, ...meta };
                // Сохраняем правки на этом устройстве
                localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

                // Заменяем изменённого мастера в списке
                masters = masters.map(m => String(m.id) === String(editingId) ? updated : m);
                // Перерисовываем административные карточки
                renderMasters();
                // Закрываем режим правки
                resetMasterForm();
                // Показываем завершение локального обновления
                setStatus('Данные мастера обновлены', 'success');
            // При пустом номере добавляем новую карточку
            } else {
                // Создаём временный номер по текущему времени
                let created = normalizeMaster({ id: Date.now(), ...apiPayload }, meta);

                // При ошибке переходим к обработчику catch
                try {
                    // Передаём нового мастера на сервер
                    const response = await fetch(API_URL, {
                        // Способ обращения к серверу
                        method: 'POST',
                        // Передаём формат данных в заголовках
                        headers: { 'Content-Type': 'application/json' },
                        // Собираем содержимое запроса
                        body: JSON.stringify(apiPayload)
                    });

                    // Проверяем создание записи в базе
                    if (response.ok) {
                        // Читаем присвоенный номер и остальные поля
                        const savedDb = await response.json();
                        // Заменяем временную карточку ответом сервера
                        created = normalizeMaster(savedDb, meta);
                    }
                // При сбое связи остаётся временный номер
                } catch {
                    // Если сервер не запущен, оставляем локальный объект
                }

                // Загружаем текущие анкеты устройства
                const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
                // Добавляем подготовленную карточку по её номеру
                savedMetaMap[created.id] = { ...created, ...meta };
                // Сохраняем дополненный список в браузере
                localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

                // Показываем нового мастера первым
                masters.unshift(created);
                // Обновляем список и число карточек
                renderMasters();
                // Очищаем поля для следующего мастера
                resetMasterForm();
                // Подтверждаем добавление в список
                setStatus('Мастер добавлен', 'success');
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Выводим ошибку обработки формы
            setStatus(err.message || 'Ошибка при сохранении мастера', 'error');
        // Выполняем очистку при любом результате запроса
        } finally {
            // Разрешаем повторное сохранение
            if (submitBtn) submitBtn.disabled = false;
        }
    });

    // Заполняем строку адреса при открытии
    updateAddressPreview();
    // Запускаем первую загрузку списка
    loadMasters();
});