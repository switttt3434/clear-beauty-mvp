document.addEventListener('DOMContentLoaded', () => {
    const API_URL = '/api/Masters';
    const STORAGE_KEY = 'clearBeautyAdminMasters';

    const form = document.getElementById('masterForm');
    const listContainer = document.getElementById('mastersList');
    const countBadge = document.getElementById('countBadge');
    const menuButtons = document.querySelectorAll('.admin-menu-item');

    const masterIdInput = document.getElementById('masterId');
    const masterPhotoUrlInput = document.getElementById('masterPhotoUrl');
    const masterNameInput = document.getElementById('masterName');
    const masterSalonNameInput = document.getElementById('masterSalonName');
    const masterCategorySelect = document.getElementById('masterCategory');
    const masterSpecInput = document.getElementById('masterRole') || document.getElementById('masterSpecialization');
    const masterPriceInput = document.getElementById('masterPrice');
    const masterRatingSelect = document.getElementById('masterRating');
    const masterPhoneInput = document.getElementById('masterPhone');
    const masterDistrictInput = document.getElementById('masterDistrict');
    const masterStreetInput = document.getElementById('masterStreet');
    const masterHouseInput = document.getElementById('masterHouse');
    const masterAddressInput = document.getElementById('masterAddress');
    const addressPreviewEl = document.getElementById('addressPreview');
    const masterPhotoFileInput = document.getElementById('masterPhotoFile');
    const masterPhotoPreviewEl = document.getElementById('masterPhotoPreview');
    const photoStatusEl = document.getElementById('photoStatus');
    const masterDescriptionInput = document.getElementById('masterDescription');
    const formTitleEl = document.getElementById('masterFormTitle');
    const submitBtn = document.getElementById('saveMasterBtn') || form?.querySelector('button[type="submit"]');
    const cancelEditBtn = document.getElementById('cancelEditMasterBtn');
    const formStatusEl = document.getElementById('formStatus');

    const defaultSubmitText = submitBtn ? submitBtn.textContent : 'Добавить мастера';
    const defaultFormTitle = formTitleEl ? formTitleEl.textContent : 'Новый мастер или салон';

    let masters = [];
    let isUploadingPhoto = false;
    let pendingDeleteId = null;

    const deleteModal = document.getElementById('adminDeleteModal');
    const deleteMessage = document.getElementById('adminDeleteMessage');
    const deleteConfirmBtn = document.getElementById('adminDeleteConfirmBtn');

    function openDeleteModal(id, label) {
        pendingDeleteId = id;
        if (deleteMessage) {
            deleteMessage.textContent = `Удалить мастера «${label}»? Это действие нельзя отменить.`;
        }
        if (deleteModal) deleteModal.hidden = false;
    }

    function closeDeleteModal() {
        pendingDeleteId = null;
        if (deleteModal) deleteModal.hidden = true;
    }

    async function deleteMasterById(id) {
        try {
            // Даже при сбое запроса карточка исчезнет из списка в этом браузере.
            await fetch(`${API_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' });
        } catch {
            // Игнорируем ошибку, если DELETE ещё не реализован
        }

        if (masterIdInput && String(masterIdInput.value) === String(id)) {
            resetMasterForm();
        }

        masters = masters.filter(m => String(m.id) !== String(id));
        const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        delete savedMetaMap[id];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

        renderMasters();
    }

    deleteModal?.querySelectorAll('[data-admin-delete-cancel]').forEach(el => {
        el.addEventListener('click', closeDeleteModal);
    });

    deleteConfirmBtn?.addEventListener('click', async () => {
        const id = pendingDeleteId;
        if (!id) return;
        closeDeleteModal();
        await deleteMasterById(id);
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && deleteModal && !deleteModal.hidden) {
            closeDeleteModal();
        }
    });

    menuButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            menuButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const targetId = btn.getAttribute('data-target');
            const targetEl = document.getElementById(targetId);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    function escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll(">", '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');
    }

    function cleanStreet(street) {
        return String(street ?? '')
            .replace(/^(ул\.?|улица)\s+/i, '')
            .trim();
    }

    function cleanHouse(house) {
        return String(house ?? '')
            .replace(/^(д\.?|дом)\s*/i, '')
            .trim();
    }

    function formatStandardAddress(street, house, fallbackAddress = '') {
        const s = cleanStreet(street);
        const h = cleanHouse(house);

        if (s) {
            return h ? `Ул. ${s}, д. ${h}` : `Ул. ${s}`;
        }

        const raw = String(fallbackAddress ?? '').trim();
        if (!raw) return '';

        const normalized = raw.replace(/^(ул\.?|улица)\s+/i, '').trim();
        return normalized ? `Ул. ${normalized}` : '';
    }

    function parseAddress(fullAddress) {
        if (!fullAddress) return { street: '', house: '' };

        const withoutStreetWord = String(fullAddress)
            .replace(/^(ул\.?|улица)\s+/i, '')
            .trim();

        const parts = withoutStreetWord.split(/,\s*(?:д\.?|дом)\s*/i);
        return {
            street: cleanStreet(parts[0] || ''),
            house: cleanHouse(parts[1] || '')
        };
    }

    function updateAddressPreview() {
        const formatted = formatStandardAddress(
            masterStreetInput?.value,
            masterHouseInput?.value,
            masterAddressInput?.value
        );

        if (addressPreviewEl) {
            addressPreviewEl.textContent = formatted
                ? `Итоговый формат: ${formatted}`
                : 'Итоговый формат: не указан';
        }
    }

    function setStatus(message, type = '') {
        if (!formStatusEl) return;
        formStatusEl.textContent = message;
        formStatusEl.className = `status-msg ${type}`.trim();
    }

    function setPhotoPreview(url, statusText = '') {
        const cleanUrl = String(url ?? '').trim();
        if (masterPhotoPreviewEl) {
            if (cleanUrl) {
                masterPhotoPreviewEl.src = cleanUrl;
                masterPhotoPreviewEl.hidden = false;
                masterPhotoPreviewEl.style.display = 'block';
            } else {
                masterPhotoPreviewEl.removeAttribute('src');
                masterPhotoPreviewEl.hidden = true;
                masterPhotoPreviewEl.style.display = 'none';
            }
        }

        if (photoStatusEl) {
            photoStatusEl.textContent = statusText || (cleanUrl ? 'Фото прикреплено' : 'Фото не выбрано');
        }
    }

    function getMinPriceFromServices(services) {
        if (!Array.isArray(services) || services.length === 0) return 0;
        const prices = services
            .map(s => Number(s.price ?? s.Price ?? 0))
            .filter(p => p > 0);
        return prices.length ? Math.min(...prices) : 0;
    }

    function resolveSalonName(raw, extraMeta = {}) {
        const direct = raw.salonName ?? raw.SalonName ?? raw.salon ?? raw.Salon ?? extraMeta.salonName ?? '';
        return String(direct).trim();
    }

    function normalizeMaster(raw, extraMeta = {}) {
        const services = raw.services ?? raw.Services ?? [];
        const minServicePrice = getMinPriceFromServices(services);
        const rawAddress = raw.address ?? raw.Address ?? extraMeta.address ?? '';
        const formattedAddress = formatStandardAddress(
            extraMeta.street,
            extraMeta.house,
            rawAddress
        ) || rawAddress;

        const salonName = resolveSalonName(raw, extraMeta);

        return {
            id: raw.id ?? raw.Id ?? Date.now() + Math.random(),
            name: raw.name ?? raw.Name ?? extraMeta.name ?? 'Без имени',
            salonName,
            isSalon: Boolean(salonName),
            specialization: raw.specialization ?? raw.Specialization ?? extraMeta.specialization ?? 'Специалист',
            phone: raw.phone ?? raw.Phone ?? extraMeta.phone ?? '',
            district: raw.district ?? raw.District ?? extraMeta.district ?? '',
            address: formattedAddress,
            description: raw.description ?? raw.Description ?? extraMeta.description ?? '',
            photoUrl: raw.photoUrl ?? raw.PhotoUrl ?? extraMeta.photoUrl ?? '',
            price: Number(extraMeta.price ?? minServicePrice ?? 0),
            category: extraMeta.category ?? (raw.specialization ?? raw.Specialization ?? 'Услуги'),
            rating: extraMeta.rating ?? '5.0'
        };
    }

    async function uploadMasterPhoto(file) {
        const formData = new FormData();
        formData.append('file', file);

        isUploadingPhoto = true;
        // Пока фото загружается, блокируем сохранение, чтобы в форму попал новый адрес снимка.
        if (submitBtn) submitBtn.disabled = true;
        setPhotoPreview(masterPhotoUrlInput?.value, 'Загрузка фото...');

        try {
            const response = await fetch(`${API_URL}/upload-photo`, {
                method: 'POST',
                body: formData
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.photoUrl) {
                throw new Error(data.message || 'Не удалось загрузить фото');
            }

            if (masterPhotoUrlInput) {
                masterPhotoUrlInput.value = data.photoUrl;
            }
            setPhotoPreview(data.photoUrl, 'Фото загружено');
            setStatus('', '');
        } catch (err) {
            if (masterPhotoFileInput) masterPhotoFileInput.value = '';
            setPhotoPreview(masterPhotoUrlInput?.value, 'Ошибка загрузки фото');
            setStatus(err.message || 'Ошибка при загрузке фото', 'error');
        } finally {
            isUploadingPhoto = false;
            if (submitBtn) submitBtn.disabled = false;
        }
    }

    function resetMasterForm() {
        form?.reset();
        if (masterIdInput) masterIdInput.value = '';
        if (masterPhotoUrlInput) masterPhotoUrlInput.value = '';
        if (masterPhotoFileInput) masterPhotoFileInput.value = '';
        if (masterAddressInput) masterAddressInput.value = '';
        if (masterSalonNameInput) masterSalonNameInput.value = '';

        if (formTitleEl) formTitleEl.textContent = defaultFormTitle;
        if (submitBtn) submitBtn.textContent = defaultSubmitText;
        if (cancelEditBtn) {
            cancelEditBtn.hidden = true;
            cancelEditBtn.style.display = 'none';
        }

        setPhotoPreview('', 'Фото не выбрано');
        updateAddressPreview();
        setStatus('', '');
    }

    window.startEditMaster = function (id) {
        const master = masters.find(m => String(m.id) === String(id));
        if (!master) return;

        if (masterIdInput) masterIdInput.value = master.id;
        if (masterNameInput) masterNameInput.value = master.name || '';
        if (masterSalonNameInput) masterSalonNameInput.value = (master.salonName || '').trim();

        if (masterCategorySelect) {
            const hasOption = Array.from(masterCategorySelect.options).some(opt => opt.value === master.category);
            if (hasOption) masterCategorySelect.value = master.category;
        }
        if (masterSpecInput) masterSpecInput.value = master.specialization || '';
        if (masterPriceInput && master.price > 0) masterPriceInput.value = master.price;
        if (masterRatingSelect && master.rating) masterRatingSelect.value = String(master.rating);
        if (masterPhoneInput) masterPhoneInput.value = master.phone || '';
        if (masterDistrictInput) masterDistrictInput.value = master.district || '';
        if (masterDescriptionInput) masterDescriptionInput.value = master.description || '';
        if (masterPhotoUrlInput) masterPhotoUrlInput.value = master.photoUrl || '';
        if (masterPhotoFileInput) masterPhotoFileInput.value = '';

        const { street, house } = parseAddress(master.address);
        if (masterStreetInput) masterStreetInput.value = street;
        if (masterHouseInput) masterHouseInput.value = house;
        if (masterAddressInput) masterAddressInput.value = master.address || '';
        updateAddressPreview();

        setPhotoPreview(
            master.photoUrl || '',
            master.photoUrl ? 'Текущее фото мастера' : 'Фото не добавлено'
        );

        if (formTitleEl) formTitleEl.textContent = `Редактировать мастера: ${master.name}`;
        if (submitBtn) submitBtn.textContent = 'Сохранить изменения';
        if (cancelEditBtn) {
            cancelEditBtn.hidden = false;
            cancelEditBtn.style.display = 'inline-flex';
        }

        setStatus(`Редактирование карточки #${master.id}`, '');
        form?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    async function loadMasters() {
        const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');

        try {
            // Дополняем карточки с сервера данными из браузера. При ошибке показываем только сохранённые здесь карточки.
            const response = await fetch(API_URL);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const data = await response.json();
            const list = Array.isArray(data) ? data : (data.items || data.data || []);

            masters = list.map(item => {
                const id = item.id ?? item.Id;
                return normalizeMaster(item, savedMetaMap[id] || {});
            });
        } catch {
            masters = Object.values(savedMetaMap).map(m => normalizeMaster(m, m));
        }

        renderMasters();
    }

    function renderMasters() {
        listContainer.innerHTML = '';
        if (countBadge) countBadge.textContent = masters.length;

        if (masters.length === 0) {
            listContainer.innerHTML = '<p style="color: var(--text-muted); font-size: 14px;">Пока нет мастеров в списке.</p>';
            return;
        }

        masters.forEach(master => {
            const initials = master.name
                .split(' ')
                .filter(Boolean)
                .map(n => n[0])
                .join('')
                .substring(0, 2)
                .toUpperCase() || 'М';

            const locationText = [master.district, master.address].filter(Boolean).join(', ');
            const priceText = master.price > 0 ? `от ${master.price} ₽` : 'цена по услугам';
            const salonLabel = master.salonName
                ? ` • Салон: ${escapeHtml(master.salonName)}`
                : '';

            const avatarHtml = master.photoUrl
                ? `<img class="admin-master-badge" src="${escapeHtml(master.photoUrl)}" alt="${escapeHtml(master.name)}" style="object-fit: cover;" />`
                : `<div class="admin-master-badge">${escapeHtml(initials)}</div>`;

            const item = document.createElement('div');
            item.className = 'admin-master-item';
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
            listContainer.appendChild(item);
        });

    }

    listContainer?.addEventListener('click', event => {
        const editBtn = event.target.closest('.admin-btn-edit');
        if (editBtn) {
            window.startEditMaster(editBtn.getAttribute('data-id'));
            return;
        }

        const deleteBtn = event.target.closest('.admin-btn-delete');
        if (!deleteBtn) return;

        const id = deleteBtn.getAttribute('data-id');
        const master = masters.find(m => String(m.id) === String(id));
        const label = master?.name || `ID ${id}`;
        openDeleteModal(id, label);
    });

    masterStreetInput?.addEventListener('input', updateAddressPreview);
    masterHouseInput?.addEventListener('input', updateAddressPreview);
    masterAddressInput?.addEventListener('input', updateAddressPreview);

    masterPhotoFileInput?.addEventListener('change', async () => {
        const file = masterPhotoFileInput.files?.[0];
        if (!file) return;
        await uploadMasterPhoto(file);
    });

    cancelEditBtn?.addEventListener('click', resetMasterForm);
    form?.addEventListener('reset', () => {
        setTimeout(() => {
            if (masterIdInput) masterIdInput.value = '';
            if (masterPhotoUrlInput) masterPhotoUrlInput.value = '';
            if (masterSalonNameInput) masterSalonNameInput.value = '';
            setPhotoPreview('', 'Фото не выбрано');
            updateAddressPreview();
        }, 0);
    });

    // Одна форма отвечает за создание и редактирование. По выбранному мастеру определяем, какую запись сохранить.
    form?.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (isUploadingPhoto) {
            setStatus('Дождитесь окончания загрузки фото', 'error');
            return;
        }

        const editingId = masterIdInput?.value?.trim() || '';
        const name = masterNameInput?.value.trim() || '';
        const salonName = masterSalonNameInput?.value.trim() || '';
        const category = masterCategorySelect?.value || 'Услуги';
        const specialization = masterSpecInput?.value.trim() || category;
        const price = Number(masterPriceInput?.value) || 0;
        const rating = masterRatingSelect?.value || '5.0';
        const phone = masterPhoneInput?.value.trim() || '';
        const district = masterDistrictInput?.value.trim() || '';
        const street = cleanStreet(masterStreetInput?.value || '');
        const house = cleanHouse(masterHouseInput?.value || '');
        const fallbackAddress = masterAddressInput?.value.trim() || '';
        const address = formatStandardAddress(street, house, fallbackAddress);
        const description = masterDescriptionInput?.value.trim() || '';
        const photoUrl = masterPhotoUrlInput?.value.trim() || '';

        const meta = {
            name,
            salonName,
            isSalon: Boolean(salonName),
            category,
            specialization,
            price,
            rating,
            phone,
            district,
            street,
            house,
            address,
            description,
            photoUrl
        };

        const apiPayload = {
            Name: name,
            SalonName: salonName,
            Specialization: specialization,
            Phone: phone,
            District: district,
            Street: street,
            House: house,
            Address: address,
            Description: description,
            PhotoUrl: photoUrl
        };

        if (!editingId) {
            apiPayload.InitialServiceName = category;
            apiPayload.InitialServicePrice = price > 0 ? price : null;
            apiPayload.InitialServiceDuration = 60;
        }

        if (submitBtn) submitBtn.disabled = true;
        setStatus(editingId ? 'Сохранение изменений...' : 'Добавление мастера...', '');

        try {
            if (editingId) {
                let updated = normalizeMaster({ id: editingId, ...apiPayload }, meta);

                try {
                    const response = await fetch(`${API_URL}/${encodeURIComponent(editingId)}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(apiPayload)
                    });

                    if (response.ok) {
                        const savedDb = await response.json();
                        updated = normalizeMaster(savedDb, meta);
                    }
                } catch {
                    // Если сервер недоступен, обновляем локально
                }

                const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
                savedMetaMap[updated.id] = { ...savedMetaMap[updated.id], ...updated, ...meta };
                localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

                masters = masters.map(m => String(m.id) === String(editingId) ? updated : m);
                renderMasters();
                resetMasterForm();
                setStatus('Данные мастера обновлены', 'success');
            } else {
                let created = normalizeMaster({ id: Date.now(), ...apiPayload }, meta);

                try {
                    const response = await fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(apiPayload)
                    });

                    if (response.ok) {
                        const savedDb = await response.json();
                        created = normalizeMaster(savedDb, meta);
                    }
                } catch {
                    // Если сервер не запущен, оставляем локальный объект
                }

                const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
                savedMetaMap[created.id] = { ...created, ...meta };
                localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

                masters.unshift(created);
                renderMasters();
                resetMasterForm();
                setStatus('Мастер добавлен', 'success');
            }
        } catch (err) {
            setStatus(err.message || 'Ошибка при сохранении мастера', 'error');
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });

    updateAddressPreview();
    loadMasters();
});