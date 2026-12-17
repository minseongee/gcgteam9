// 사장 관리 화면(사장 홈): 탭 두 개로 나눈다 (사장 계정만)
//   - '가게 정보' 탭: 카페 정보 수정(이름·위치 설명·영업시간), 지도 위치 찍기
//   - '메뉴' 탭: 메뉴 가격 변경, 메뉴 이름·타입 수정과 삭제, 새 메뉴 추가
//   지금 탭은 주소 끝(#info / #menu)에 남겨, 새로고침해도 같은 탭이 열린다
// 사장은 이 화면만 쓴다: 손님용 화면은 leaveIfOwner로 여기로 돌아오므로 하단 탭·뒤로 버튼 없이 로그아웃만 둔다
// 부르는 기능 함수: Auth.getCurrentUser, Account.getMyCafe, Cafes.getCafe, Cafes.getMenuTypes, Cafes.getMapPins,
//                   Account.updateCafe, Account.updateLocation, Account.updatePrice, Account.updateMenu,
//                   Account.deleteMenu, Account.addMenu, Account.logout

(function () {
    const app = document.getElementById('app');
    const MAP_IMAGE = 'img/campus-map.png';
    let cafe = null;
    let header = null;
    let menuBox = null;
    let pinLabel = null;   // 지도 위 내 카페 핀의 이름표 (카페 이름을 바꾸면 같이 바꿈)

    // 역할: 이름표 + 입력칸 하나를 만든다
    // 입력: labelText - 이름표, type - input type, value - 처음 값, placeholder - 안내 글자
    // 출력: { field, input }
    function makeField(labelText, type, value, placeholder) {
        const field = el('label', 'field owner-field', labelText);
        const input = el('input', 'input');
        input.type = type;
        input.value = value;
        input.placeholder = placeholder;
        field.appendChild(input);
        return { field: field, input: input };
    }

    // 역할: 위쪽 제목을 '내 카페 관리 · 카페 이름'으로 쓴다
    // 입력: 없음
    // 출력: 없음
    function renderTitle() {
        header.querySelector('.page-title').textContent = '내 카페 관리 · ' + cafe.name;
        if (pinLabel !== null) {
            pinLabel.textContent = cafe.name;
        }
    }

    // 역할: 카페 정보 입력칸(이름·위치 설명·영업시간)과 저장 버튼을 그린다
    // 입력: parent - 그릴 자리 ('가게 정보' 탭)
    // 출력: 없음
    function renderCafeInfo(parent) {
        const section = el('section', 'section');
        section.appendChild(el('h2', 'owner-title', '카페 정보'));
        const name = makeField('카페 이름', 'text', cafe.name, '');
        const place = makeField('위치 설명', 'text', cafe.locationText, '예: [건물 1] 1층');
        const hours = makeField('영업시간', 'text', cafe.openHours, '예: 평일 08:30-19:00');
        section.appendChild(name.field);
        section.appendChild(place.field);
        section.appendChild(hours.field);

        const save = el('button', 'btn btn-outline', '카페 정보 저장');
        save.type = 'button';
        save.addEventListener('click', function () {
            try {
                cafe = Account.updateCafe(cafe.id, {
                    name: name.input.value,
                    locationText: place.input.value.trim(),
                    openHours: hours.input.value.trim()
                });
                name.input.value = cafe.name;
                renderTitle();
                showNotice('카페 정보를 저장했어요');
            } catch (e) {
                showError(e.message);
            }
        });
        section.appendChild(save);
        parent.appendChild(section);
    }

    // 역할: 지도 위치 칸을 그린다. 지도를 누르면 그 자리로 핀이 옮겨지고(아직 저장 안 함),
    //       '위치 저장'을 눌러야 Account.updateLocation으로 저장한다. '되돌리기'는 저장된 자리로 핀을 돌려놓는다
    // 입력: parent - 그릴 자리 ('가게 정보' 탭)
    // 출력: 지도를 저장된 핀(없으면 가운데)으로 스크롤하는 함수. 탭이 숨겨져 있으면 크기를 못 재므로
    //       탭을 열 때 다시 부른다 (처음 한 번만 옮김)
    function renderLocation(parent) {
        const section = el('section', 'section');
        section.appendChild(el('h2', 'owner-title', '지도 위치'));
        const hint = el('p', 'muted small', '지도에서 카페 자리를 누른 뒤 위치 저장을 눌러 주세요.');
        section.appendChild(hint);

        // 지금 저장된 자리 (지도 밖이거나 아직 없으면 null)
        let saved = null;
        const pins = Cafes.getMapPins();
        for (let i = 0; i < pins.length; i++) {
            if (pins[i].cafeId === cafe.id) {
                saved = { x: pins[i].x, y: pins[i].y };
            }
        }
        let draft = saved;
        let canPick = true;   // 지도 그림을 못 불러오면 false (누른 자리를 위치로 바꿀 수 없음)

        const scroller = el('div', 'map-scroll owner-map-scroll');
        const canvas = el('div', 'map-canvas owner-map-canvas');
        const image = el('img', 'map-image');
        image.alt = '캠퍼스 지도';
        const layer = el('div', 'map-layer owner-map-layer');
        const pin = el('span', 'map-pin owner-map-pin');
        pin.appendChild(makePinShape(cafe.area));
        pinLabel = el('span', 'map-pin-label', cafe.name);
        pin.appendChild(pinLabel);
        layer.appendChild(pin);
        canvas.appendChild(image);
        canvas.appendChild(layer);
        scroller.appendChild(canvas);
        section.appendChild(scroller);

        const actions = el('div', 'owner-edit-actions owner-map-actions');
        const undo = el('button', 'btn btn-outline', '되돌리기');
        undo.type = 'button';
        const save = el('button', 'btn btn-primary', '위치 저장');
        save.type = 'button';
        actions.appendChild(undo);
        actions.appendChild(save);
        section.appendChild(actions);
        parent.appendChild(section);

        // 역할: 핀을 draft 자리에 놓고, 저장된 자리와 다를 때만 버튼을 켠다
        // 입력: 없음
        // 출력: 없음
        function showPin() {
            pin.hidden = draft === null;
            if (draft !== null) {
                pin.style.left = draft.x + '%';
                pin.style.top = draft.y + '%';
            }
            const changed = draft !== saved;
            save.disabled = !changed;
            undo.disabled = !changed;
        }

        canvas.addEventListener('click', function (event) {
            if (!canPick) {
                return;
            }
            const rect = canvas.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width * 100;
            const y = (event.clientY - rect.top) / rect.height * 100;
            if (x < 0 || x > 100 || y < 0 || y > 100) {
                return;
            }
            draft = { x: x, y: y };
            showPin();
        });
        undo.addEventListener('click', function () {
            draft = saved;
            showPin();
        });
        save.addEventListener('click', function () {
            try {
                Account.updateLocation(cafe.id, draft.x, draft.y);
                saved = draft;
                showPin();
                showNotice('지도 위치를 저장했어요');
            } catch (e) {
                showError(e.message);
            }
        });

        // 지도 그림이 없으면 누른 자리를 위치로 바꿀 수 없으므로 고르기를 막는다
        image.addEventListener('error', function () {
            canvas.replaceChild(el('div', 'map-placeholder', '지도 이미지 준비 중'), image);
            layer.remove();
            canPick = false;
            hint.textContent = '지도 이미지가 없어 위치를 고를 수 없어요.';
            draft = saved;
            showPin();
            save.disabled = true;
            undo.disabled = true;
        });
        // 지도가 열리면 저장된 핀(없으면 지도 가운데)이 먼저 보이게 스크롤을 옮긴다
        // 그림을 다 불러왔고 탭이 보일 때만 옮길 수 있으므로, 그림을 불러왔을 때와 탭을 열 때 둘 다 부른다
        let centered = false;
        function centerMap() {
            if (centered || !image.complete || image.naturalWidth === 0 || scroller.clientWidth === 0) {
                return;
            }
            const x = saved === null ? 50 : saved.x;
            const y = saved === null ? 50 : saved.y;
            scroller.scrollLeft = canvas.offsetWidth * x / 100 - scroller.clientWidth / 2;
            scroller.scrollTop = canvas.offsetHeight * y / 100 - scroller.clientHeight / 2;
            centered = true;
        }
        image.addEventListener('load', centerMap);
        image.src = MAP_IMAGE;
        showPin();
        return centerMap;
    }

    // 역할: 메뉴 타입 고르는 select를 만든다 (메뉴 추가 폼, 메뉴 수정 칸에서 같이 씀)
    // 입력: selectedId - 처음에 골라 둘 타입 id (없으면 null)
    // 출력: select 요소
    function makeTypeSelect(selectedId) {
        const select = el('select', 'input');
        const types = Cafes.getMenuTypes();
        for (let i = 0; i < types.length; i++) {
            const option = el('option', '', types[i].name);
            option.value = types[i].id;
            option.selected = types[i].id === selectedId;
            select.appendChild(option);
        }
        return select;
    }

    // 역할: 메뉴 한 줄 아래에 펼치는 수정 칸(이름, 타입, 삭제·취소·저장)을 만든다
    // 입력: menu - MenuItem, close - 수정 칸을 닫는 함수
    // 출력: 수정 칸 요소
    function makeEditPanel(menu, close) {
        const panel = el('div', 'owner-edit');
        const name = makeField('메뉴 이름', 'text', menu.name, '');
        const typeField = el('label', 'field owner-field', '메뉴 타입');
        const select = makeTypeSelect(menu.typeId);
        typeField.appendChild(select);
        panel.appendChild(name.field);
        panel.appendChild(typeField);

        const actions = el('div', 'owner-edit-actions');
        const remove = el('button', 'btn btn-outline', '삭제');
        remove.type = 'button';
        remove.addEventListener('click', function () {
            let question = "'" + menu.name + "' 메뉴를 삭제할까요?";
            if (menu.reviewCount > 0) {
                question += ' 리뷰 ' + menu.reviewCount + '개도 함께 삭제돼요.';
            }
            if (!confirm(question)) {
                return;
            }
            try {
                const deleted = Account.deleteMenu(menu.id);
                renderMenus();
                showNotice("'" + deleted.name + "' 메뉴를 삭제했어요");
            } catch (e) {
                showError(e.message);
            }
        });
        const cancel = el('button', 'btn btn-outline', '취소');
        cancel.type = 'button';
        cancel.addEventListener('click', close);
        const save = el('button', 'btn btn-primary', '저장');
        save.type = 'button';
        save.addEventListener('click', function () {
            const typeId = Number(select.value);
            if (typeId !== menu.typeId && menu.reviewCount > 0) {
                const question = '타입을 바꾸면 이 메뉴 리뷰에 남은 ' + menu.typeName +
                    ' 평가 버튼이 지워지고, 비교함에서도 빠져요. 바꿀까요?';
                if (!confirm(question)) {
                    return;
                }
            }
            try {
                const updated = Account.updateMenu(menu.id, { name: name.input.value, typeId: typeId });
                renderMenus();
                showNotice("'" + updated.name + "' 메뉴를 저장했어요");
            } catch (e) {
                showError(e.message);
            }
        });
        actions.appendChild(remove);
        actions.appendChild(cancel);
        actions.appendChild(save);
        panel.appendChild(actions);
        return panel;
    }

    // 역할: 메뉴 목록(줄마다 가격 입력칸 + '변경')을 그린다. 메뉴 이름을 누르면 이름·타입 수정, 삭제 칸이 펼쳐진다
    //       메뉴를 추가·수정·삭제한 뒤에도 다시 부름 (타입이 바뀌면 묶음 위치도 바뀌므로)
    // 입력: 없음
    // 출력: 없음
    function renderMenus() {
        menuBox.textContent = '';
        const groups = Cafes.getCafe(cafe.id).menusByType;
        if (groups.length === 0) {
            menuBox.appendChild(el('p', 'empty', '아직 메뉴가 없어요. 아래에서 추가해 주세요.'));
            return;
        }
        const list = el('div', 'list-group');
        for (let i = 0; i < groups.length; i++) {
            for (let j = 0; j < groups[i].menus.length; j++) {
                const menu = groups[i].menus[j];
                const row = el('div', 'list-row owner-row');
                const main = el('button', 'list-main owner-menu-button');
                main.type = 'button';
                main.setAttribute('aria-expanded', 'false');
                main.appendChild(el('span', 'owner-menu-name', menu.name));
                main.appendChild(el('span', 'list-sub', menu.typeName));
                row.appendChild(main);

                let panel = null;
                const closePanel = function () {
                    panel.remove();
                    panel = null;
                    main.setAttribute('aria-expanded', 'false');
                };
                main.addEventListener('click', function () {
                    if (panel !== null) {
                        closePanel();
                        return;
                    }
                    panel = makeEditPanel(menu, closePanel);
                    row.after(panel);
                    main.setAttribute('aria-expanded', 'true');
                    panel.querySelector('input').focus();
                });

                const label = el('label', 'owner-price');
                label.appendChild(el('span', 'sr-only', menu.name + ' 가격'));
                const input = el('input', 'input');
                input.type = 'number';
                input.min = '1';
                input.step = '100';
                input.value = menu.price;
                label.appendChild(input);
                row.appendChild(label);

                const change = el('button', 'btn btn-outline owner-change', '변경');
                change.type = 'button';
                change.addEventListener('click', function () {
                    try {
                        const updated = Account.updatePrice(menu.id, Number(input.value));
                        input.value = updated.price;
                        showNotice(updated.name + ' 가격을 ' + formatPrice(updated.price) + '으로 바꿨어요');
                    } catch (e) {
                        showError(e.message);
                    }
                });
                row.appendChild(change);
                list.appendChild(row);
            }
        }
        menuBox.appendChild(list);
    }

    // 역할: 새 메뉴 추가 폼(이름, 타입, 가격, 옵션)을 그린다
    // 입력: parent - 그릴 자리 ('메뉴' 탭)
    // 출력: 없음
    function renderAddForm(parent) {
        const section = el('section', 'section owner-add');
        section.appendChild(el('h2', 'owner-title', '새 메뉴 추가'));
        const name = makeField('메뉴 이름', 'text', '', '예: 바닐라 라떼');
        section.appendChild(name.field);

        const pair = el('div', 'owner-pair');
        const typeField = el('label', 'field owner-field', '메뉴 타입');
        const select = makeTypeSelect(null);
        typeField.appendChild(select);
        const price = makeField('가격(원)', 'number', '', '0');
        price.input.min = '1';
        price.input.step = '100';
        pair.appendChild(typeField);
        pair.appendChild(price.field);
        section.appendChild(pair);

        const options = makeField('옵션 (선택)', 'text', '', '예: 샷 추가 +500');
        section.appendChild(options.field);

        const add = el('button', 'btn btn-primary', '메뉴 추가');
        add.type = 'button';
        add.addEventListener('click', function () {
            try {
                const menu = Account.addMenu(cafe.id, {
                    name: name.input.value,
                    typeId: Number(select.value),
                    price: Number(price.input.value),
                    options: options.input.value.trim()
                });
                name.input.value = '';
                price.input.value = '';
                options.input.value = '';
                renderMenus();
                showNotice("'" + menu.name + "' 메뉴를 추가했어요");
            } catch (e) {
                showError(e.message);
            }
        });
        section.appendChild(add);
        parent.appendChild(section);
    }

    // 역할: '가게 정보' / '메뉴' 탭 막대와 두 탭 자리를 만든다. 고른 탭은 주소 끝(#info / #menu)에 남긴다
    // 입력: onShowInfo - '가게 정보' 탭이 보일 때마다 부를 함수 (지도 스크롤 맞추기)
    // 출력: { info, menu } 두 탭 자리 요소
    function renderTabs(onShowInfo) {
        const tabs = el('div', 'underline-tabs');
        const panels = {
            info: el('div', 'owner-panel'),
            menu: el('div', 'owner-panel')
        };
        const items = [
            { key: 'info', label: '가게 정보' },
            { key: 'menu', label: '메뉴' }
        ];
        const buttons = [];
        for (let i = 0; i < items.length; i++) {
            const button = el('button', '', items[i].label);
            button.type = 'button';
            button.addEventListener('click', function () {
                show(items[i].key);
                // replace: 탭을 바꿀 때마다 '뒤로' 기록이 쌓이지 않게
                location.replace('#' + items[i].key);
            });
            buttons.push(button);
            tabs.appendChild(button);
        }
        app.appendChild(tabs);
        app.appendChild(panels.info);
        app.appendChild(panels.menu);

        // 역할: 고른 탭만 보이게 하고 탭 버튼 강조를 맞춘다
        // 입력: key - 'info' | 'menu'
        // 출력: 없음
        function show(key) {
            for (let i = 0; i < items.length; i++) {
                const selected = items[i].key === key;
                buttons[i].classList.toggle('is-selected', selected);
                buttons[i].setAttribute('aria-pressed', String(selected));
                panels[items[i].key].hidden = !selected;
            }
            if (key === 'info') {
                onShowInfo();
            }
        }

        show(location.hash === '#menu' ? 'menu' : 'info');
        return panels;
    }

    // 역할: 위쪽 바 오른쪽에 로그아웃 버튼을 붙인다 (사장은 마이 화면을 안 쓰므로 여기서 로그아웃)
    // 입력: 없음
    // 출력: 없음
    function renderLogout() {
        const actions = el('div', 'header-actions');
        const logout = el('button', 'my-logout', '로그아웃');
        logout.type = 'button';
        logout.addEventListener('click', function () {
            Account.logout();
            location.replace('index.html');
        });
        actions.appendChild(logout);
        header.appendChild(actions);
    }

    // 역할: 화면 전체(위쪽 바, 탭 두 개와 각 탭 내용)를 그린다. 로그인 안 했으면 로그인 화면, 사장이 아니면 안내 후 홈으로
    // 입력: 없음
    // 출력: 없음
    function render() {
        header = renderHeader('내 카페 관리', false);
        const user = Auth.getCurrentUser();
        if (user === null) {
            location.replace(loginUrl());
            return;
        }
        if (user.role !== 'owner') {
            alert('카페 사장 계정만 쓸 수 있는 화면이에요. 홈으로 이동합니다.');
            location.replace('index.html');
            return;
        }
        renderLogout();
        try {
            cafe = Account.getMyCafe();
            renderTitle();
            // 지도는 '가게 정보' 탭 안에 있으므로, 탭을 만든 뒤 그려진다. 그 전에 탭이 열리면 아무것도 안 함
            let centerMap = function () {};
            const panels = renderTabs(function () {
                centerMap();
            });
            renderCafeInfo(panels.info);
            centerMap = renderLocation(panels.info);
            centerMap();

            const section = el('section', 'section');
            const head = el('div', 'row-between');
            head.appendChild(el('h2', 'owner-title', '메뉴 · 가격'));
            head.appendChild(el('span', 'muted small', '메뉴 이름을 누르면 수정·삭제'));
            section.appendChild(head);
            menuBox = el('div', '');
            section.appendChild(menuBox);
            panels.menu.appendChild(section);
            renderMenus();

            renderAddForm(panels.menu);
        } catch (e) {
            showError(e.message);
            app.appendChild(el('p', 'empty', e.message));
        }
    }

    render();
})();
