/**************************************************
*	myNewTabWE by sakuyaa.
*
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

let myNewTabWE = {
	bingIndex: 0,   //Bing图片历史天数
	isCheckingUpdate: false,
	isSnapping: false,
	scrollLockTimer: null,
	clockTimer: null,
	activeResultIndex: -1,
	matchedSites: [],
	dragState: null,
	modalTarget: null,
	modalToken: 0,
	contextTarget: null,
	config: {},
	sites: [],
	countdowns: [],
	notes: { text: '', todos: [] },
	
	//获取参数
	getStorage: async () => {
		try {
			const storage = await getStoredData();
			myNewTabWE.config = storage.config;
			myNewTabWE.sites = storage.sites;
			myNewTabWE.countdowns = storage.countdowns;
			myNewTabWE.notes = storage.notes;
		} catch (e) {
			notify(e, '获取myNewTabWE配置失败');
			throw e;
		}
	},

	//初始化时钟
	initClock: () => {
		const clockEl = $id('clock');
		const updateClock = () => {
			if (!myNewTabWE.config.showClock) {
				clockEl.hidden = true;
				return;
			}
			clockEl.hidden = false;
			const now = new Date();
			const hh = String(now.getHours()).padStart(2, '0');
			const mm = String(now.getMinutes()).padStart(2, '0');
			clockEl.textContent = `${hh}:${mm}`;
		};
		updateClock();
		if (!myNewTabWE.clockTimer) {
			myNewTabWE.clockTimer = setInterval(updateClock, 1000);
		}
	},

	//初始化日期
	initDate: () => {
		let date = Solar.getSolar(new Date());
		$id('solar-date').textContent = date.date;
		$id('solar-festival').textContent = date.festival;
		$id('solar-holiday').textContent = date.holiday;
		date = Lunar.getLunar(new Date());
		$id('lunar-date').textContent = date.date;
		$id('lunar-festival').textContent = date.festival;
		$id('lunar-holiday').textContent = date.holiday;
	},

	//获取当前搜索引擎
	getCurrentEngine: () => {
		const engines = myNewTabWE.config.searchEngines || BUILTIN_SEARCH_ENGINES;
		return engines.find(e => e.id === myNewTabWE.config.searchEngine) || engines[0];
	},

	//渲染顶部搜索栏与引擎菜单
	renderSearch: () => {
		const section = $id('search-section');
		if (!myNewTabWE.config.showSearch) {
			section.hidden = true;
			return;
		}
		section.hidden = false;
		const engine = myNewTabWE.getCurrentEngine();
		const badge = $id('engine-badge');
		badge.textContent = engine.badge;
		badge.style.backgroundColor = engine.color;
		$id('engine-name').textContent = engine.name;

		const menu = $id('engine-menu');
		menu.textContent = '';
		for (const item of (myNewTabWE.config.searchEngines || BUILTIN_SEARCH_ENGINES)) {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'engine-option' + (item.id === engine.id ? ' active' : '');
			const b = document.createElement('span');
			b.className = 'engine-badge';
			b.style.backgroundColor = item.color;
			b.textContent = item.badge;
			const label = document.createElement('span');
			label.textContent = item.name;
			btn.appendChild(b);
			btn.appendChild(label);
			btn.addEventListener('click', async () => {
				myNewTabWE.config.searchEngine = item.id;
				menu.hidden = true;
				myNewTabWE.renderSearch();
				$id('search-input').focus();
				await saveStoredData({ config: myNewTabWE.config });
			});
			menu.appendChild(btn);
		}
	},

	//本地导航即时检索
	renderSearchResults: () => {
		const query = $id('search-input').value.trim().toLowerCase();
		const box = $id('search-results');
		box.textContent = '';
		myNewTabWE.matchedSites = [];
		myNewTabWE.activeResultIndex = -1;
		if (!query) {
			box.hidden = true;
			return;
		}
		for (const group of myNewTabWE.sites) {
			if (group.name?.toLowerCase() === 'yooo') {
				continue;
			}
			const groupMatch = group.name?.toLowerCase().includes(query);
			for (const site of group.list) {
				if (
					groupMatch ||
					site.title?.toLowerCase().includes(query) ||
					site.url?.toLowerCase().includes(query)
				) {
					myNewTabWE.matchedSites.push({ groupName: group.name, site });
					if (myNewTabWE.matchedSites.length >= 8) {
						break;
					}
				}
			}
			if (myNewTabWE.matchedSites.length >= 8) {
				break;
			}
		}
		if (!myNewTabWE.matchedSites.length) {
			box.hidden = true;
			return;
		}
		box.hidden = false;
		myNewTabWE.matchedSites.forEach(({ groupName, site }) => {
			const a = document.createElement('a');
			a.className = 'search-result-item';
			a.href = site.url;
			if (myNewTabWE.config.newTabOpen) {
				a.target = '_blank';
			}
			a.appendChild(createSiteIconElement(site, 'search-result-icon'));
			const titleEl = document.createElement('span');
			titleEl.className = 'search-result-title';
			titleEl.textContent = site.title || site.url;
			a.appendChild(titleEl);
			if (groupName) {
				const groupEl = document.createElement('span');
				groupEl.className = 'search-result-group';
				groupEl.textContent = groupName;
				a.appendChild(groupEl);
			}
			const urlEl = document.createElement('span');
			urlEl.className = 'search-result-url';
			try {
				urlEl.textContent = new URL(site.url).hostname;
			} catch {
				urlEl.textContent = site.url;
			}
			a.appendChild(urlEl);
			box.appendChild(a);
		});
	},

	//高亮本地搜索结果
	updateActiveSearchResult: () => {
		const items = $id('search-results').querySelectorAll('.search-result-item');
		items.forEach((el, idx) => {
			const active = idx === myNewTabWE.activeResultIndex;
			el.classList.toggle('active', active);
			if (active) {
				el.scrollIntoView({ block: 'nearest' });
			}
		});
	},

	//初始化搜索监听器
	initSearchListener: () => {
		const input = $id('search-input');
		const menu = $id('engine-menu');
		const resultsBox = $id('search-results');

		$id('engine-btn').addEventListener('click', e => {
			e.stopPropagation();
			resultsBox.hidden = true;
			menu.hidden = !menu.hidden;
		});

		input.addEventListener('input', () => {
			menu.hidden = true;
			myNewTabWE.renderSearchResults();
		});

		input.addEventListener('keydown', async e => {
			if (e.key === 'Tab') {
				e.preventDefault();
				const engines = myNewTabWE.config.searchEngines || BUILTIN_SEARCH_ENGINES;
				const idx = engines.findIndex(item => item.id === myNewTabWE.getCurrentEngine().id);
				const next = engines[(idx + 1) % engines.length];
				myNewTabWE.config.searchEngine = next.id;
				myNewTabWE.renderSearch();
				await saveStoredData({ config: myNewTabWE.config });
			} else if (e.key === 'ArrowDown' && myNewTabWE.matchedSites.length) {
				e.preventDefault();
				myNewTabWE.activeResultIndex = myNewTabWE.activeResultIndex >= myNewTabWE.matchedSites.length - 1
					? -1
					: myNewTabWE.activeResultIndex + 1;
				myNewTabWE.updateActiveSearchResult();
			} else if (e.key === 'ArrowUp' && myNewTabWE.matchedSites.length) {
				e.preventDefault();
				myNewTabWE.activeResultIndex = myNewTabWE.activeResultIndex <= -1
					? myNewTabWE.matchedSites.length - 1
					: myNewTabWE.activeResultIndex - 1;
				myNewTabWE.updateActiveSearchResult();
			} else if (e.key === 'Escape') {
				if (input.value || !resultsBox.hidden || !menu.hidden) {
					e.stopPropagation();
					input.value = '';
					resultsBox.hidden = true;
					menu.hidden = true;
					myNewTabWE.matchedSites = [];
					myNewTabWE.activeResultIndex = -1;
				}
			}
		});

		$id('search-form').addEventListener('submit', e => {
			e.preventDefault();
			if (myNewTabWE.activeResultIndex >= 0 && myNewTabWE.matchedSites[myNewTabWE.activeResultIndex]) {
				const target = myNewTabWE.matchedSites[myNewTabWE.activeResultIndex].site.url;
				if (myNewTabWE.config.newTabOpen) {
					window.open(target, '_blank');
				} else {
					location.href = target;
				}
				return;
			}
			const query = input.value.trim();
			if (!query) {
				return;
			}
			const engine = myNewTabWE.getCurrentEngine();
			location.href = engine.url.replace('%s', encodeURIComponent(query));
		});

		document.addEventListener('click', e => {
			if (!$id('search-section').contains(e.target)) {
				menu.hidden = true;
				resultsBox.hidden = true;
			}
		});
	},

	//渲染主题按钮提示
	updateThemeButton: () => {
		const labels = {
			auto: '主题：跟随系统（点击切换）',
			dark: '主题：深色毛玻璃（点击切换）',
			light: '主题：浅色毛玻璃（点击切换）'
		};
		$id('theme-toggle').title = labels[myNewTabWE.config.theme] || labels.auto;
	},

	//切换纯净赏图模式
	setZenMode: enabled => {
		document.body.classList.toggle('zen-mode', enabled);
	},

	//渲染壁纸版权角标
	renderWallpaperInfo: () => {
		const infoEl = $id('wallpaper-info');
		const copyright = localStorage.getItem('imageCopyright') || '';
		const copyrightLink = localStorage.getItem('imageCopyrightLink') || '';
		infoEl.textContent = '';
		if (!copyright) {
			infoEl.hidden = true;
			return;
		}
		infoEl.hidden = false;
		if (/^https?:\/\//i.test(copyrightLink)) {
			const a = document.createElement('a');
			a.href = copyrightLink;
			a.target = '_blank';
			a.rel = 'noopener noreferrer';
			a.textContent = copyright;
			infoEl.appendChild(a);
		} else {
			infoEl.textContent = copyright;
		}
	},

	//创建标准线性SVG图标
	createSvgIcon: type => {
		const NS = 'http://www.w3.org/2000/svg';
		const svg = document.createElementNS(NS, 'svg');
		svg.setAttribute('viewBox', '0 0 24 24');
		svg.setAttribute('fill', 'none');
		svg.setAttribute('stroke', 'currentColor');
		svg.setAttribute('stroke-width', '2');
		svg.setAttribute('stroke-linecap', 'round');
		svg.setAttribute('stroke-linejoin', 'round');
		if (type === 'grid') {
			svg.setAttribute('width', '15');
			svg.setAttribute('height', '15');
			for (const [x, y] of [[3, 3], [14, 3], [14, 14], [3, 14]]) {
				const r = document.createElementNS(NS, 'rect');
				r.setAttribute('x', x);
				r.setAttribute('y', y);
				r.setAttribute('width', '7');
				r.setAttribute('height', '7');
				r.setAttribute('rx', '1');
				svg.appendChild(r);
			}
		} else if (type === 'list') {
			svg.setAttribute('width', '15');
			svg.setAttribute('height', '15');
			for (const y of [6, 12, 18]) {
				const line = document.createElementNS(NS, 'line');
				line.setAttribute('x1', '8');
				line.setAttribute('y1', y);
				line.setAttribute('x2', '21');
				line.setAttribute('y2', y);
				svg.appendChild(line);
				const dot = document.createElementNS(NS, 'line');
				dot.setAttribute('x1', '3');
				dot.setAttribute('y1', y);
				dot.setAttribute('x2', '3.01');
				dot.setAttribute('y2', y);
				svg.appendChild(dot);
			}
		} else if (type === 'edit') {
			svg.setAttribute('width', '11');
			svg.setAttribute('height', '11');
			const p = document.createElementNS(NS, 'path');
			p.setAttribute('d', 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z');
			svg.appendChild(p);
		} else {
			svg.setAttribute('width', '16');
			svg.setAttribute('height', '16');
			for (const [x1, y1, x2, y2] of [[12, 5, 12, 19], [5, 12, 19, 12]]) {
				const line = document.createElementNS(NS, 'line');
				line.setAttribute('x1', x1);
				line.setAttribute('y1', y1);
				line.setAttribute('x2', x2);
				line.setAttribute('y2', y2);
				svg.appendChild(line);
			}
		}
		return svg;
	},

	//更新布局切换按钮图标与提示
	updateLayoutButton: () => {
		const btn = $id('layout-toggle');
		const isList = myNewTabWE.config.navLayout === 'list';
		btn.textContent = '';
		btn.appendChild(myNewTabWE.createSvgIcon(isList ? 'grid' : 'list'));
		btn.title = isList ? '当前：列表视图（点击切换为网格视图）' : '当前：网格视图（点击切换为列表视图）';
	},

	//清除拖拽高亮状态
	clearDragIndicators: () => {
		myNewTabWE.dragState = null;
		document.querySelectorAll('.dragging, .drag-over').forEach(el => {
			el.classList.remove('dragging', 'drag-over');
		});
	},

	//构建站点链接内容
	buildSiteAnchor: (site, titleClass = '') => {
		const a = document.createElement('a');
		a.draggable = false;
		a.href = /^javascript:/i.test(String(site.url || '').trim()) ? '#' : site.url;
		if (myNewTabWE.config.newTabOpen) {
			a.target = '_blank';
		}
		const iconEl = createSiteIconElement(site, 'site-icon');
		iconEl.draggable = false;
		a.appendChild(iconEl);
		const titleEl = document.createElement('span');
		if (titleClass) {
			titleEl.className = titleClass;
		}
		titleEl.textContent = site.title;
		a.appendChild(titleEl);
		return a;
	},

	//为站点节点绑定拖拽排序与右键菜单
	attachSiteInteractions: (el, groupIndex, siteIndex) => {
		el.draggable = true;
		el.addEventListener('contextmenu', e => {
			e.preventDefault();
			myNewTabWE.openContextMenu(e, groupIndex, siteIndex);
		});
		el.addEventListener('dragstart', e => {
			e.stopPropagation();
			myNewTabWE.closeContextMenu();
			myNewTabWE.dragState = { type: 'site', groupIndex, siteIndex };
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = 'move';
				e.dataTransfer.setData('text/plain', `site:${groupIndex}:${siteIndex}`);
			}
			el.classList.add('dragging');
		});
		el.addEventListener('dragover', e => {
			if (myNewTabWE.dragState?.type !== 'site') {
				return;
			}
			const { groupIndex: fromGroup, siteIndex: fromSite } = myNewTabWE.dragState;
			if (fromGroup === groupIndex && fromSite === siteIndex) {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
			el.classList.add('drag-over');
		});
		el.addEventListener('dragleave', () => {
			el.classList.remove('drag-over');
		});
		el.addEventListener('drop', async e => {
			if (myNewTabWE.dragState?.type !== 'site') {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
			const { groupIndex: fromGroup, siteIndex: fromSite } = myNewTabWE.dragState;
			myNewTabWE.clearDragIndicators();
			if (fromGroup === groupIndex && fromSite === siteIndex) {
				return;
			}
			const [moved] = myNewTabWE.sites[fromGroup].list.splice(fromSite, 1);
			myNewTabWE.sites[groupIndex].list.splice(siteIndex, 0, moved);
			myNewTabWE.renderSites();
			await saveStoredData({ sites: myNewTabWE.sites });
		});
		el.addEventListener('dragend', myNewTabWE.clearDragIndicators);
	},

	//为分组容器绑定分组拖拽排序与站点跨组放入
	attachGroupInteractions: (handleEl, containerEl, groupIndex) => {
		handleEl.draggable = true;
		handleEl.addEventListener('dragstart', e => {
			myNewTabWE.closeContextMenu();
			myNewTabWE.dragState = { type: 'group', groupIndex };
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = 'move';
				e.dataTransfer.setData('text/plain', `group:${groupIndex}`);
			}
			containerEl.classList.add('dragging');
		});
		handleEl.addEventListener('dragend', myNewTabWE.clearDragIndicators);

		containerEl.addEventListener('dragover', e => {
			if (!myNewTabWE.dragState) {
				return;
			}
			if (myNewTabWE.dragState.type === 'group' && myNewTabWE.dragState.groupIndex === groupIndex) {
				return;
			}
			e.preventDefault();
			containerEl.classList.add('drag-over');
		});
		containerEl.addEventListener('dragleave', e => {
			if (!containerEl.contains(e.relatedTarget)) {
				containerEl.classList.remove('drag-over');
			}
		});
		containerEl.addEventListener('drop', async e => {
			if (!myNewTabWE.dragState) {
				return;
			}
			e.preventDefault();
			const state = myNewTabWE.dragState;
			myNewTabWE.clearDragIndicators();
			if (state.type === 'group') {
				if (state.groupIndex === groupIndex) {
					return;
				}
				const [movedGroup] = myNewTabWE.sites.splice(state.groupIndex, 1);
				myNewTabWE.sites.splice(groupIndex, 0, movedGroup);
			} else if (state.type === 'site') {
				const [movedSite] = myNewTabWE.sites[state.groupIndex].list.splice(state.siteIndex, 1);
				myNewTabWE.sites[groupIndex].list.push(movedSite);
			}
			myNewTabWE.renderSites();
			await saveStoredData({ sites: myNewTabWE.sites });
		});
	},

	//渲染导航网址（支持网格/列表视图、首字图标、快捷编辑与拖拽排序）
	renderSites: () => {
		myNewTabWE.updateLayoutButton();
		const container = $id('nav-content');
		container.textContent = '';

		const hasVisibleGroup = myNewTabWE.sites.some(g => g.name?.toLowerCase() !== 'yooo');
		if (!myNewTabWE.sites.length || !hasVisibleGroup) {
			const empty = document.createElement('div');
			empty.className = 'nav-empty';
			const text = document.createElement('span');
			text.textContent = '还没有添加常用网址';
			const addBtn = document.createElement('button');
			addBtn.type = 'button';
			addBtn.className = 'btn-primary';
			addBtn.textContent = '+ 立即添加';
			addBtn.addEventListener('click', () => myNewTabWE.openSiteModal(0, -1));
			empty.appendChild(text);
			empty.appendChild(addBtn);
			container.appendChild(empty);
			if (!myNewTabWE.sites.length) {
				return;
			}
		}

		const isList = myNewTabWE.config.navLayout === 'list';
		const groupsWrap = document.createElement('div');
		groupsWrap.className = `nav-groups ${isList ? 'layout-list' : 'layout-grid'}`;

		myNewTabWE.sites.forEach((group, groupIndex) => {
			const isYooo = group.name?.toLowerCase() === 'yooo';
			if (isList) {
				const row = document.createElement('div');
				row.className = 'nav-list-row';
				if (isYooo) {
					row.hidden = true;
					row.setAttribute('name', 'yooo');
				}
				const th = document.createElement('div');
				th.className = 'nav-list-th';
				th.textContent = group.name;
				const items = document.createElement('div');
				items.className = 'nav-list-items';
				group.list.forEach((site, siteIndex) => {
					const chip = document.createElement('div');
					chip.className = 'site-chip';
					chip.appendChild(myNewTabWE.buildSiteAnchor(site));
					myNewTabWE.attachSiteInteractions(chip, groupIndex, siteIndex);
					items.appendChild(chip);
				});
				const addBtn = document.createElement('button');
				addBtn.type = 'button';
				addBtn.className = 'list-add-btn';
				addBtn.title = `向「${group.name}」添加网址`;
				addBtn.textContent = '+';
				addBtn.addEventListener('click', () => myNewTabWE.openSiteModal(groupIndex, -1));
				items.appendChild(addBtn);

				myNewTabWE.attachGroupInteractions(th, row, groupIndex);
				row.appendChild(th);
				row.appendChild(items);
				groupsWrap.appendChild(row);
			} else {
				const block = document.createElement('div');
				block.className = 'nav-group-block';
				if (isYooo) {
					block.hidden = true;
					block.setAttribute('name', 'yooo');
				}
				const header = document.createElement('div');
				header.className = 'group-header';
				const nameEl = document.createElement('span');
				nameEl.className = 'group-header-name';
				nameEl.textContent = group.name;
				header.appendChild(nameEl);

				const grid = document.createElement('div');
				grid.className = 'group-grid';
				group.list.forEach((site, siteIndex) => {
					const card = document.createElement('div');
					card.className = 'site-card';
					card.appendChild(myNewTabWE.buildSiteAnchor(site, 'site-card-title'));

					const editBtn = document.createElement('button');
					editBtn.type = 'button';
					editBtn.className = 'site-card-edit';
					editBtn.title = '编辑';
					editBtn.appendChild(myNewTabWE.createSvgIcon('edit'));
					editBtn.addEventListener('click', e => {
						e.preventDefault();
						e.stopPropagation();
						myNewTabWE.openSiteModal(groupIndex, siteIndex);
					});
					card.appendChild(editBtn);

					myNewTabWE.attachSiteInteractions(card, groupIndex, siteIndex);
					grid.appendChild(card);
				});

				const addCard = document.createElement('button');
				addCard.type = 'button';
				addCard.className = 'site-add-card';
				addCard.title = `向「${group.name}」添加网址`;
				addCard.appendChild(myNewTabWE.createSvgIcon('plus'));
				const addLabel = document.createElement('span');
				addLabel.textContent = '添加';
				addCard.appendChild(addLabel);
				addCard.addEventListener('click', () => myNewTabWE.openSiteModal(groupIndex, -1));
				grid.appendChild(addCard);

				myNewTabWE.attachGroupInteractions(header, block, groupIndex);
				block.appendChild(header);
				block.appendChild(grid);
				groupsWrap.appendChild(block);
			}
		});
		container.appendChild(groupsWrap);
	},

	//打开主页内网址编辑弹窗
	openSiteModal: (groupIndex = 0, siteIndex = -1) => {
		myNewTabWE.closeContextMenu();
		const isEdit = siteIndex >= 0 && myNewTabWE.sites[groupIndex]?.list[siteIndex];
		const site = isEdit ? myNewTabWE.sites[groupIndex].list[siteIndex] : { title: '', url: '', icon: '' };
		myNewTabWE.modalTarget = { groupIndex: isEdit ? groupIndex : -1, siteIndex: isEdit ? siteIndex : -1 };
		myNewTabWE.modalToken++;

		$id('site-modal-title').textContent = isEdit ? '编辑网址' : '添加网址';
		const select = $id('site-group-select');
		select.textContent = '';
		myNewTabWE.sites.forEach((group, idx) => {
			const opt = document.createElement('option');
			opt.value = String(idx);
			opt.textContent = group.name;
			select.appendChild(opt);
		});
		const newOpt = document.createElement('option');
		newOpt.value = '__new__';
		newOpt.textContent = '+ 新建分组...';
		select.appendChild(newOpt);

		if (myNewTabWE.sites.length > 0 && groupIndex >= 0 && groupIndex < myNewTabWE.sites.length) {
			select.value = String(groupIndex);
			$id('site-group-new-wrap').hidden = true;
			$id('site-group-new').required = false;
		} else {
			select.value = '__new__';
			$id('site-group-new-wrap').hidden = false;
			$id('site-group-new').required = true;
		}
		$id('site-group-new').value = '';
		$id('site-edit-title').value = site.title;
		$id('site-edit-url').value = site.url;
		$id('site-edit-icon').value = site.icon;
		const getBtn = $id('site-edit-geticon');
		getBtn.disabled = false;
		getBtn.textContent = '获取';
		$id('site-edit-delete').hidden = !isEdit;

		$id('site-modal').hidden = false;
		if (select.value === '__new__') {
			$id('site-group-new').focus();
		} else {
			$id('site-edit-title').focus();
		}
	},

	closeSiteModal: () => {
		$id('site-modal').hidden = true;
		myNewTabWE.modalTarget = null;
		myNewTabWE.modalToken++;
	},

	openContextMenu: (e, groupIndex, siteIndex) => {
		myNewTabWE.contextTarget = { groupIndex, siteIndex };
		const menu = $id('site-context-menu');
		menu.hidden = false;
		const x = Math.min(e.clientX, window.innerWidth - menu.offsetWidth - 8);
		const y = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8);
		menu.style.left = Math.max(8, x) + 'px';
		menu.style.top = Math.max(8, y) + 'px';
	},

	closeContextMenu: () => {
		$id('site-context-menu').hidden = true;
		myNewTabWE.contextTarget = null;
	},

	initSiteActions: () => {
		$id('layout-toggle').addEventListener('click', async () => {
			myNewTabWE.config.navLayout = myNewTabWE.config.navLayout === 'list' ? 'grid' : 'list';
			myNewTabWE.renderSites();
			await saveStoredData({ config: myNewTabWE.config });
		});

		$id('add-site').addEventListener('click', () => {
			myNewTabWE.openSiteModal(0, -1);
		});

		$id('site-group-select').addEventListener('change', e => {
			const isNew = e.target.value === '__new__';
			$id('site-group-new-wrap').hidden = !isNew;
			$id('site-group-new').required = isNew;
			if (isNew) {
				$id('site-group-new').focus();
			}
		});

		$id('site-edit-url').addEventListener('blur', e => {
			const val = e.target.value.trim();
			if (val && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val)) {
				e.target.value = 'https://' + val;
			}
		});

		$id('site-edit-upload').addEventListener('click', () => {
			const upload = $id('site-icon-upload');
			upload.value = '';
			upload.onchange = () => {
				if (!upload.files?.length) {
					return;
				}
				const reader = new FileReader();
				reader.onload = () => {
					$id('site-edit-icon').value = reader.result;
				};
				reader.readAsDataURL(upload.files[0]);
			};
			upload.click();
		});

		$id('site-edit-geticon').addEventListener('click', async () => {
			const token = myNewTabWE.modalToken;
			const btn = $id('site-edit-geticon');
			btn.disabled = true;
			btn.textContent = '获取中';
			try {
				const dataUrl = await fetchSiteIcon($id('site-edit-url').value);
				if (token === myNewTabWE.modalToken) {
					$id('site-edit-icon').value = dataUrl;
				}
			} catch (e) {
				if (token === myNewTabWE.modalToken) {
					notify(e.message || e, '获取图标失败');
				}
			} finally {
				if (token === myNewTabWE.modalToken) {
					btn.textContent = '获取';
				}
				btn.disabled = false;
			}
		});

		$id('site-edit-delete').addEventListener('click', async () => {
			const target = myNewTabWE.modalTarget;
			if (!target || target.siteIndex < 0) {
				return;
			}
			myNewTabWE.sites[target.groupIndex]?.list.splice(target.siteIndex, 1);
			myNewTabWE.closeSiteModal();
			myNewTabWE.renderSites();
			await saveStoredData({ sites: myNewTabWE.sites });
		});

		$id('site-edit-form').addEventListener('submit', async e => {
			e.preventDefault();
			const target = myNewTabWE.modalTarget;
			if (!target) {
				return;
			}
			let destGroupIdx;
			if ($id('site-group-select').value === '__new__') {
				const groupName = $id('site-group-new').value.trim();
				if (!groupName) {
					return;
				}
				myNewTabWE.sites.push({ name: groupName, list: [] });
				destGroupIdx = myNewTabWE.sites.length - 1;
			} else {
				destGroupIdx = parseInt($id('site-group-select').value, 10);
			}

			const newSite = {
				title: $id('site-edit-title').value.trim(),
				url: $id('site-edit-url').value.trim(),
				icon: $id('site-edit-icon').value.trim()
			};
			if (target.siteIndex >= 0) {
				if (target.groupIndex === destGroupIdx) {
					myNewTabWE.sites[destGroupIdx].list[target.siteIndex] = newSite;
				} else {
					myNewTabWE.sites[target.groupIndex].list.splice(target.siteIndex, 1);
					myNewTabWE.sites[destGroupIdx].list.push(newSite);
				}
			} else {
				myNewTabWE.sites[destGroupIdx].list.push(newSite);
			}

			myNewTabWE.closeSiteModal();
			myNewTabWE.renderSites();
			await saveStoredData({ sites: myNewTabWE.sites });
		});

		$id('site-edit-cancel').addEventListener('click', myNewTabWE.closeSiteModal);
		$id('site-edit-close').addEventListener('click', myNewTabWE.closeSiteModal);
		$id('site-modal').addEventListener('click', e => {
			if (e.target === $id('site-modal')) {
				myNewTabWE.closeSiteModal();
			}
		});

		$id('ctx-edit').addEventListener('click', () => {
			const target = myNewTabWE.contextTarget;
			if (target) {
				myNewTabWE.openSiteModal(target.groupIndex, target.siteIndex);
			}
		});
		$id('ctx-delete').addEventListener('click', async () => {
			const target = myNewTabWE.contextTarget;
			myNewTabWE.closeContextMenu();
			if (!target) {
				return;
			}
			myNewTabWE.sites[target.groupIndex]?.list.splice(target.siteIndex, 1);
			myNewTabWE.renderSites();
			await saveStoredData({ sites: myNewTabWE.sites });
		});
		document.addEventListener('click', e => {
			if (!$id('site-context-menu').contains(e.target)) {
				myNewTabWE.closeContextMenu();
			}
		});
	},

	//安全构造本地日期（闰年2月29日非闰年回退2月28日）
	buildSafeLocalDate: (year, month, day) => {
		const dt = new Date(year, month - 1, day);
		if (dt.getMonth() !== month - 1) {
			return new Date(year, month - 1, day - 1);
		}
		return dt;
	},

	//计算倒计时/纪念日天数差
	computeCountdownDiff: (item, now = new Date()) => {
		const parts = String(item.date || '').split('-').map(n => parseInt(n, 10));
		if (parts.length !== 3 || parts.some(Number.isNaN)) {
			return null;
		}
		const [year, month, day] = parts;
		const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		let target;
		if (item.repeatYearly) {
			target = myNewTabWE.buildSafeLocalDate(now.getFullYear(), month, day);
			if (target < today) {
				target = myNewTabWE.buildSafeLocalDate(now.getFullYear() + 1, month, day);
			}
		} else {
			target = new Date(year, month - 1, day);
		}
		const diffDays = Math.round((target - today) / 86400000);
		if (diffDays === 0) {
			return { label: '就是今天', isToday: true };
		}
		if (diffDays > 0) {
			return { label: `还有 ${diffDays} 天`, isToday: false };
		}
		return { label: `已过 ${Math.abs(diffDays)} 天`, isToday: false };
	},

	//渲染倒计时与纪念日徽章
	renderCountdowns: () => {
		const box = $id('countdowns');
		box.textContent = '';
		if (!myNewTabWE.countdowns.length) {
			box.hidden = true;
			return;
		}
		let rendered = 0;
		for (const item of myNewTabWE.countdowns) {
			const info = myNewTabWE.computeCountdownDiff(item);
			if (!info) {
				continue;
			}
			const pill = document.createElement('span');
			pill.className = 'glass-pill countdown-pill' + (info.isToday ? ' is-today' : '');
			const titleEl = document.createElement('span');
			titleEl.className = 'countdown-title';
			titleEl.textContent = item.title;
			const daysEl = document.createElement('span');
			daysEl.className = 'countdown-days';
			daysEl.textContent = info.label;
			pill.appendChild(titleEl);
			pill.appendChild(daysEl);
			box.appendChild(pill);
			rendered++;
		}
		box.hidden = rendered === 0;
	},

	//渲染便签与待办内容
	renderNotesWidget: () => {
		const todos = myNewTabWE.notes?.todos || [];
		const listEl = $id('todo-list');
		listEl.textContent = '';
		let remaining = 0;
		let doneCount = 0;
		for (const todo of todos) {
			if (todo.done) {
				doneCount++;
			} else {
				remaining++;
			}
			const li = document.createElement('li');
			li.className = 'todo-item' + (todo.done ? ' done' : '');
			const cb = document.createElement('input');
			cb.type = 'checkbox';
			cb.checked = todo.done;
			cb.addEventListener('change', async () => {
				todo.done = cb.checked;
				myNewTabWE.renderNotesWidget();
				await saveStoredData({ notes: myNewTabWE.notes });
			});
			const text = document.createElement('span');
			text.className = 'todo-text';
			text.textContent = todo.text;
			const del = document.createElement('button');
			del.type = 'button';
			del.className = 'todo-del';
			del.title = '删除';
			del.textContent = '×';
			del.addEventListener('click', async e => {
				e.stopPropagation();
				myNewTabWE.notes.todos = myNewTabWE.notes.todos.filter(item => item.id !== todo.id);
				myNewTabWE.renderNotesWidget();
				await saveStoredData({ notes: myNewTabWE.notes });
			});
			li.appendChild(cb);
			li.appendChild(text);
			li.appendChild(del);
			listEl.appendChild(li);
		}
		$id('todo-count').textContent = `${remaining} 项未完成`;
		$id('todo-clear-done').hidden = doneCount === 0;
		const badge = $id('todo-badge');
		badge.hidden = remaining === 0;
		badge.textContent = remaining > 99 ? '99+' : String(remaining);

		const memoInput = $id('memo-input');
		const memoVal = myNewTabWE.notes?.text || '';
		if (document.activeElement !== memoInput && memoInput.value !== memoVal) {
			memoInput.value = memoVal;
		}
	},

	//初始化折叠式便签/待办抽屉
	initNotesWidget: () => {
		const drawer = $id('notes-drawer');
		const toggleBtn = $id('notes-toggle');
		const tabs = drawer.querySelectorAll('.notes-tab');
		let memoTimer = null;

		toggleBtn.addEventListener('click', e => {
			e.stopPropagation();
			drawer.hidden = !drawer.hidden;
			if (!drawer.hidden) {
				if (!$id('todos-panel').hidden) {
					$id('todo-input').focus();
				} else {
					$id('memo-input').focus();
				}
			}
		});

		$id('notes-close').addEventListener('click', () => {
			drawer.hidden = true;
		});

		tabs.forEach(tab => {
			tab.addEventListener('click', () => {
				const targetTab = tab.dataset.tab;
				tabs.forEach(t => t.classList.toggle('active', t === tab));
				$id('todos-panel').hidden = targetTab !== 'todos';
				$id('memo-panel').hidden = targetTab !== 'memo';
				if (targetTab === 'todos') {
					$id('todo-input').focus();
				} else {
					$id('memo-input').focus();
				}
			});
		});

		$id('todo-form').addEventListener('submit', async e => {
			e.preventDefault();
			const input = $id('todo-input');
			const text = input.value.trim();
			if (!text) {
				return;
			}
			myNewTabWE.notes.todos.unshift({ id: generateId(), text, done: false });
			input.value = '';
			myNewTabWE.renderNotesWidget();
			await saveStoredData({ notes: myNewTabWE.notes });
		});

		$id('todo-clear-done').addEventListener('click', async () => {
			myNewTabWE.notes.todos = myNewTabWE.notes.todos.filter(t => !t.done);
			myNewTabWE.renderNotesWidget();
			await saveStoredData({ notes: myNewTabWE.notes });
		});

		$id('memo-input').addEventListener('input', e => {
			myNewTabWE.notes.text = e.target.value;
			$id('memo-status').textContent = '保存中...';
			clearTimeout(memoTimer);
			memoTimer = setTimeout(async () => {
				await saveStoredData({ notes: myNewTabWE.notes });
				$id('memo-status').textContent = '已保存';
			}, 400);
		});

		document.addEventListener('click', e => {
			if (!drawer.hidden && e.target.isConnected && !$id('notes-widget').contains(e.target)) {
				drawer.hidden = true;
			}
		});
	},

	//平滑滚至第二屏导航面板
	scrollToNav: () => {
		clearTimeout(myNewTabWE.scrollLockTimer);
		myNewTabWE.isSnapping = true;
		$id('engine-menu').hidden = true;
		$id('search-results').hidden = true;
		$id('nav-screen').scrollIntoView({ behavior: 'smooth', block: 'start' });
		myNewTabWE.scrollLockTimer = setTimeout(() => {
			myNewTabWE.isSnapping = false;
		}, 550);
	},

	//平滑返回首屏赏图
	scrollToHero: () => {
		clearTimeout(myNewTabWE.scrollLockTimer);
		myNewTabWE.isSnapping = true;
		window.scrollTo({ top: 0, behavior: 'smooth' });
		myNewTabWE.scrollLockTimer = setTimeout(() => {
			myNewTabWE.isSnapping = false;
		}, 550);
	},

	//同步滚动状态样式
	updateScrollViewState: () => {
		document.body.classList.toggle('in-nav-view', window.scrollY > window.innerHeight * 0.35);
	},

	//初始化两屏滚动与滚轮直达
	initScrollNavigation: () => {
		const navScreen = $id('nav-screen');
		$id('scroll-to-nav').addEventListener('click', myNewTabWE.scrollToNav);
		$id('scroll-to-top').addEventListener('click', myNewTabWE.scrollToHero);

		window.addEventListener('scroll', myNewTabWE.updateScrollViewState, { passive: true });
		myNewTabWE.updateScrollViewState();

		window.addEventListener('wheel', e => {
			if (e.ctrlKey || document.body.classList.contains('zen-mode') || !$id('site-modal').hidden) {
				return;
			}
			if (e.target.closest('#notes-drawer, #search-results, #engine-menu, #site-modal')) {
				return;
			}
			if (myNewTabWE.isSnapping) {
				e.preventDefault();
				return;
			}
			const navTop = navScreen.offsetTop;
			if (window.scrollY < 40 && e.deltaY > 12) {
				e.preventDefault();
				myNewTabWE.scrollToNav();
			} else if (Math.abs(window.scrollY - navTop) <= 40 && e.deltaY < -12) {
				e.preventDefault();
				myNewTabWE.scrollToHero();
			}
		}, { passive: false });
	},

	//初始化监听器
	initListener: () => {
		myNewTabWE.initSearchListener();
		myNewTabWE.initSiteActions();
		myNewTabWE.initNotesWidget();
		myNewTabWE.initScrollNavigation();

		//神秘的代码
		addEventListener('keydown', e => {
			if ((e.key.toLowerCase() == 'q') && e.ctrlKey) {
				for (let yooo of document.getElementsByName('yooo')) {
					yooo.hidden = false;
				}
			}
			if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && myNewTabWE.config.showSearch) {
				const active = document.activeElement;
				const isEditing = active && (
					active.tagName === 'INPUT' ||
					active.tagName === 'TEXTAREA' ||
					active.tagName === 'SELECT' ||
					active.isContentEditable
				);
				if (!isEditing && $id('site-modal').hidden && !document.body.classList.contains('zen-mode')) {
					e.preventDefault();
					if (window.scrollY > 40) {
						myNewTabWE.scrollToHero();
					}
					$id('search-input').focus({ preventScroll: true });
				}
			}
			if (e.key === 'Escape') {
				if (!$id('site-context-menu').hidden) {
					myNewTabWE.closeContextMenu();
				} else if (!$id('site-modal').hidden) {
					myNewTabWE.closeSiteModal();
				} else if (!$id('notes-drawer').hidden) {
					$id('notes-drawer').hidden = true;
				} else if (document.body.classList.contains('zen-mode')) {
					myNewTabWE.setZenMode(false);
				}
			}
		});
		addEventListener('keyup', () => {
			for (let yooo of document.getElementsByName('yooo')) {
				yooo.hidden = true;
			}
		});
		
		$id('download').addEventListener('click', e => {
			e.preventDefault();
			let imageSrc = localStorage.getItem('imageSrc');
			let imageName = localStorage.getItem('imageName') || 'bing.jpg';
			if (imageSrc) {
				myNewTabWE.downloadWallpaper(imageSrc, imageName);
			}
		});
		
		$id('change').addEventListener('click', e => {
			e.preventDefault();
			if (myNewTabWE.isNewDate()) {
				myNewTabWE.bingIndex = 0;   //过0点重新获取
			} else {
				myNewTabWE.bingIndex++;
			}
			myNewTabWE.getBingImage();
		});

		$id('zen-toggle').addEventListener('click', () => {
			myNewTabWE.setZenMode(!document.body.classList.contains('zen-mode'));
		});
		$id('zen-exit-hint').addEventListener('click', () => {
			myNewTabWE.setZenMode(false);
		});
		document.addEventListener('dblclick', e => {
			if (
				e.target === document.body ||
				e.target === $id('workspace') ||
				e.target === $id('hero-screen') ||
				e.target === $id('nav-screen') ||
				e.target === $id('hero')
			) {
				myNewTabWE.setZenMode(!document.body.classList.contains('zen-mode'));
			}
		});

		$id('theme-toggle').addEventListener('click', async () => {
			const order = ['auto', 'dark', 'light'];
			const next = order[(order.indexOf(myNewTabWE.config.theme) + 1) % order.length];
			myNewTabWE.config.theme = next;
			applyTheme(next);
			myNewTabWE.updateThemeButton();
			await saveStoredData({ config: myNewTabWE.config });
		});
		
		//自动判断并切换日期和壁纸
		let lastCheckTime = new Date();
		const checkDailyUpdate = async () => {
			if (myNewTabWE.isCheckingUpdate) {
				return;
			}
			myNewTabWE.isCheckingUpdate = true;
			try {
				let now = new Date();
				if (now.getDate() != lastCheckTime.getDate()) {   //第二天
					lastCheckTime = now;
					myNewTabWE.initDate();
					myNewTabWE.renderCountdowns();
				}
				if (myNewTabWE.config.autoChange && myNewTabWE.isNewDate()) {
					await myNewTabWE.delay(9876);   //延迟获取避免刚唤醒后没有网络
					myNewTabWE.bingIndex = 0;
					await myNewTabWE.getBingImage();
				}
			} finally {
				myNewTabWE.isCheckingUpdate = false;
			}
		};
		setInterval(checkDailyUpdate, 60000);
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden) {
				checkDailyUpdate();
			}
		});
	},

	//初始化背景图片
	initImage: () => {
		let imageSrc = localStorage.getItem('imageSrc');
		if (imageSrc) {
			document.body.style.backgroundImage = `url("${imageSrc}")`;
			myNewTabWE.renderWallpaperInfo();
			if (myNewTabWE.config.autoChange && myNewTabWE.isNewDate()) {
				myNewTabWE.getBingImage();   //过0点重新获取
			}
		} else {
			myNewTabWE.getBingImage();
		}
	},

	applyStateToUI: () => {
		document.title = myNewTabWE.config.title;
		applyTheme(myNewTabWE.config.theme);
		myNewTabWE.updateThemeButton();
		myNewTabWE.initClock();
		myNewTabWE.renderCountdowns();
		myNewTabWE.renderSearch();
		myNewTabWE.renderSites();
		myNewTabWE.renderNotesWidget();
		if ($id('search-input').value.trim()) {
			myNewTabWE.renderSearchResults();
		}
	},

	init: () => {
		myNewTabWE.applyStateToUI();
		myNewTabWE.initDate();
		myNewTabWE.initListener();
		myNewTabWE.initImage();

		if (myNewTabWE.config.enableSync && typeof syncManager !== 'undefined') {
			syncManager.pullFromSync(false).then(res => {
				if (res?.pulled) {
					myNewTabWE.config = res.data.config;
					myNewTabWE.sites = res.data.sites;
					myNewTabWE.countdowns = res.data.countdowns;
					myNewTabWE.notes = res.data.notes;
					myNewTabWE.applyStateToUI();
				}
			}).catch(e => console.warn('启动拉取云同步失败：', e));
		}

		if (typeof syncManager !== 'undefined') {
			syncManager.onSyncChanged(data => {
				myNewTabWE.config = data.config;
				myNewTabWE.sites = data.sites;
				myNewTabWE.countdowns = data.countdowns;
				myNewTabWE.notes = data.notes;
				myNewTabWE.applyStateToUI();
			});
		}

		ext.storage?.onChanged?.addListener(async (changes, areaName) => {
			if (areaName !== 'local') {
				return;
			}
			if (changes.config || changes.sites || changes.countdowns || changes.notes) {
				await myNewTabWE.getStorage();
				myNewTabWE.applyStateToUI();
			}
		});
	},
	
	getBingImage: async () => {
		let data, url, image;
		try {
			const maxHistory = Math.min(15, Math.max(2, parseInt(myNewTabWE.config.bingMaxHistory, 10) || 15));
			const offset = myNewTabWE.bingIndex % maxHistory;
			if (offset <= 7) {
				const res = await myNewTabWE.httpRequest(
					`https://cn.bing.com/HPImageArchive.aspx?format=js&n=1&mkt=zh-CN&idx=${offset}`,
					'json'
				);
				data = res.images[0];
			} else {
				const res = await myNewTabWE.httpRequest(
					`https://cn.bing.com/HPImageArchive.aspx?format=js&n=${offset - 6}&mkt=zh-CN&idx=7`,
					'json'
				);
				data = res.images[offset - 7] || res.images[res.images.length - 1];
			}
			url = 'https://cn.bing.com' + data.urlbase;
			if (myNewTabWE.config.useBigImage == 2) {
				url += '_UHD.jpg';
			} else if (myNewTabWE.config.useBigImage == 1) {
				url += '_1920x1080.jpg';
			} else if (myNewTabWE.config.useBigImage == 0) {
				url += '_1366x768.jpg';
			}
			image = await myNewTabWE.httpRequest(url, 'blob');
		} catch (e) {
			notify(e, '获取图片失败');
			return;
		}
		let reader = new FileReader();
		reader.onload = () => {
			document.body.style.backgroundImage = `url("${reader.result}")`;
			
			//保存图片、版权信息和获取时间
			localStorage.setItem('lastCheckTime', Date.now());
			localStorage.setItem('imageCopyright', data.copyright || '');
			const rawLink = data.copyrightlink || '';
			const resolvedLink = /^https?:\/\//i.test(rawLink)
				? rawLink
				: rawLink.startsWith('/') ? `https://cn.bing.com${rawLink}` : '';
			localStorage.setItem('imageCopyrightLink', resolvedLink);
			myNewTabWE.renderWallpaperInfo();

			let imageName = data.enddate + '-' +
				data.copyright.replace(/\(.*?\)/g, '').trim()
				.replace(/(\\|\/|\*|\|)/g, '')   //Win文件名不能包含下列字符
				.replace(/:/g, '：')
				.replace(/\?/g, '？')
				.replace(/("|<|>)/g, '\'') + '.jpg';
			localStorage.setItem('imageName', imageName);
			try {
				localStorage.setItem('imageSrc', reader.result);
			} catch (e) {
				//e.name == QuotaExceededError
				//UHD壁纸可能超出localStorage限制
				localStorage.setItem('imageSrc', url);
			}
			
			//自动下载壁纸
			if (myNewTabWE.config.autoDownload) {
				let dir = sanitizeDownloadDir(myNewTabWE.config.downloadDir);
				let filename = dir ? `${dir}/${imageName}` : imageName;
				myNewTabWE.downloadWallpaper(image, filename, true);
			}
		};
		reader.readAsDataURL(image);
	},
	
	downloadWallpaper: (source, filename, overwrite = false) => {
		let isBlob = source instanceof Blob;
		let isDataUrl = typeof source === 'string' && source.startsWith('data:');
		let url = isBlob
			? URL.createObjectURL(source)
			: isDataUrl
				? URL.createObjectURL(myNewTabWE.dataURItoBlob(source))
				: source;
		let options = { filename, url };
		if (overwrite) {
			options.conflictAction = 'overwrite';   //覆盖旧文件避免出现重复文件
		}
		ext.downloads.download(options).catch(e => {
			notify(e, '下载壁纸失败');
		}).finally(() => {
			if (isBlob || isDataUrl) {
				setTimeout(() => URL.revokeObjectURL(url), 60000);
			}
		});
	},
	
	dataURItoBlob: dataURI => {
		let byteString = atob(dataURI.substring(dataURI.indexOf(',') + 1));
		let arrayBuffer = new ArrayBuffer(byteString.length);
		let array = new Uint8Array(arrayBuffer);
		for (let i = 0; i < byteString.length; i++) {
			array[i] = byteString.charCodeAt(i);
		}
		return new Blob([arrayBuffer], {type: dataURI.substring(dataURI.indexOf(':') + 1, dataURI.indexOf(';'))});
	},
	
	isNewDate: item => {
		let today = new Date();
		today.setHours(0, 0, 0);   //毫秒就不管了
		let timestamp = parseInt(localStorage.getItem(item ? item : 'lastCheckTime'));
		if (!timestamp || new Date(timestamp) < today) {
			return true;
		}
		return false;
	},
	
	delay: async time => {
		let now = new Date();
		await new Promise(resolve => setTimeout(resolve, time));
		if ((new Date()).getTime() - now.getTime() - time > 999) {
			//延迟的时间比预定的还久的话，怀疑是中间电脑睡眠了，重新延迟
			return await myNewTabWE.delay(time);
		}
	},
	
	httpRequest: async (url, type) => {
		let response = await fetch(url);
		if (!response.ok) {
			throw new Error(`${response.status} ${response.statusText}`.trim());
		}
		if (type === 'json') {
			return await response.json();
		}
		if (type === 'blob') {
			return await response.blob();
		}
		return await response.text();
	}
};

myNewTabWE.getStorage().then(myNewTabWE.init, () => {});
