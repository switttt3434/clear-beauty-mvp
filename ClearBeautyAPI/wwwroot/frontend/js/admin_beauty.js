document.addEventListener('DOMContentLoaded', () => {
    const API_URL = '/api/Masters';
    const STORAGE_KEY = 'clearBeautyAdminMasters';

    const form = document.getElementById('masterForm');
    const listContainer = document.getElementById('mastersList');
    const countBadge = document.getElementById('countBadge');
    const menuButtons = document.querySelectorAll('.admin-menu-item');

    let masters = [];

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

    function getMinPriceFromServices(services) {
        if (!Array.isArray(services) || services.length === 0) return 0;
        const prices = services
            .map(s => Number(s.price ?? s.Price ?? 0))
            .filter(p => p > 0);
        return prices.length ? Math.min(...prices) : 0;
    }

    function normalizeMaster(raw, extraMeta = {}) {
        const services = raw.services ?? raw.Services ?? [];
        const minServicePrice = getMinPriceFromServices(services);

        return {
            id: raw.id ?? raw.Id ?? Date.now() + Math.random(),
            name: raw.name ?? raw.Name ?? 'Без имени',
            specialization: raw.specialization ?? raw.Specialization ?? 'Специалист',
            phone: raw.phone ?? raw.Phone ?? '',
            district: raw.district ?? raw.District ?? '',
            address: raw.address ?? raw.Address ?? '',
            description: raw.description ?? raw.Description ?? '',
            price: Number(extraMeta.price ?? minServicePrice ?? 0),
            category: extraMeta.category ?? (raw.specialization ?? raw.Specialization ?? 'Услуги'),
            distance: extraMeta.distance ?? 2.5,
            rating: extraMeta.rating ?? '5.0',
            online: extraMeta.online ?? true,
            home: extraMeta.home ?? false,
            workingNow: extraMeta.workingNow ?? true
        };
    }

    async function loadMasters() {
        const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');

        try {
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
        countBadge.textContent = masters.length;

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

            const item = document.createElement('div');
            item.className = 'admin-master-item';
            item.innerHTML = `
                <div class="admin-master-left">
                    <div class="admin-master-badge">${initials}</div>
                    <div class="admin-master-details">
                        <h4>${master.name}</h4>
                        <div class="admin-master-meta">
                            ${master.specialization} • ${priceText} • ★ ${master.rating}
                            ${locationText ? ` • ${locationText}` : ''}
                        </div>
                        <div class="admin-tags-row">
                            <span class="admin-tag">${master.category}</span>
                            ${master.phone ? `<span class="admin-tag">${master.phone}</span>` : ''}
                            ${master.online ? '<span class="admin-tag">Онлайн-запись</span>' : ''}
                            ${master.home ? '<span class="admin-tag">Мастер на дом</span>' : ''}
                            ${master.workingNow ? '<span class="admin-tag status-active">Работает сейчас</span>' : ''}
                        </div>
                    </div>
                </div>
                <button type="button" class="admin-btn-delete" data-id="${master.id}">Удалить</button>
            `;
            listContainer.appendChild(item);
        });

        document.querySelectorAll('.admin-btn-delete').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');

                try {
                    await fetch(`${API_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' });
                } catch {
                    // Игнорируем ошибку, если DELETE ещё не реализован в контроллере
                }

                masters = masters.filter(m => String(m.id) !== String(id));
                const savedMetaMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
                delete savedMetaMap[id];
                localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMetaMap));

                renderMasters();
            });
        });
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const name = document.getElementById('masterName').value.trim();
        const category = document.getElementById('masterCategory').value;
        const specialization = document.getElementById('masterRole').value.trim() || category;
        const price = Number(document.getElementById('masterPrice').value) || 0;
        const distance = Number(document.getElementById('masterDistance').value) || 2.5;
        const rating = document.getElementById('masterRating').value;
        const phone = document.getElementById('masterPhone')?.value.trim() || '';
        const district = document.getElementById('masterDistrict')?.value.trim() || '';
        const address = document.getElementById('masterAddress')?.value.trim() || '';
        const description = document.getElementById('masterDescription')?.value.trim() || '';

        const meta = {
            category,
            specialization,
            price,
            distance,
            rating,
            phone,
            district,
            address,
            description,
            online: document.getElementById('filterOnline').checked,
            home: document.getElementById('filterHome').checked,
            workingNow: document.getElementById('filterNow').checked
        };

        const apiPayload = {
            Name: name,
            Specialization: specialization,
            Phone: phone,
            District: district,
            Address: address,
            Description: description,
            InitialServiceName: category,
            InitialServicePrice: price > 0 ? price : null,
            InitialServiceDuration: 60
        };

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
        form.reset();
    });

    loadMasters();
});