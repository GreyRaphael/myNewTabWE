/**************************************************
*	myNewTabWE by sakuyaa.
*
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

let myNewTabWE = {
	bingIndex: 0,   //Bing图片历史天数
	isCheckingUpdate: false,
	clockTimer: null,
	activeResultIndex: -1,
	matchedSites: [],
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

	//渲染导航网址（基础版，批次4升级为网格/列表与内联编辑拖拽）
	renderSites: () => {
		const container = $id('nav-content');
		container.textContent = '';
		const groupsWrap = document.createElement('div');
		groupsWrap.className = 'nav-groups layout-list';
		for (const group of myNewTabWE.sites) {
			const row = document.createElement('div');
			row.className = 'nav-list-row';
			if (group.name?.toLowerCase() === 'yooo') {
				row.hidden = true;
				row.setAttribute('name', 'yooo');
			}
			const th = document.createElement('div');
			th.className = 'nav-list-th';
			th.textContent = group.name;
			const items = document.createElement('div');
			items.className = 'nav-list-items';
			for (const site of group.list) {
				const chip = document.createElement('div');
				chip.className = 'site-chip';
				const a = document.createElement('a');
				a.href = site.url;
				if (myNewTabWE.config.newTabOpen) {
					a.target = '_blank';
				}
				a.appendChild(createSiteIconElement(site, 'site-icon'));
				const span = document.createElement('span');
				span.textContent = site.title;
				a.appendChild(span);
				chip.appendChild(a);
				items.appendChild(chip);
			}
			row.appendChild(th);
			row.appendChild(items);
			groupsWrap.appendChild(row);
		}
		container.appendChild(groupsWrap);
	},

	//初始化监听器
	initListener: () => {
		myNewTabWE.initSearchListener();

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
				if (!isEditing && !document.body.classList.contains('zen-mode')) {
					e.preventDefault();
					$id('search-input').focus();
				}
			}
			if (e.key === 'Escape' && document.body.classList.contains('zen-mode')) {
				myNewTabWE.setZenMode(false);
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
			if (e.target === document.body || e.target === $id('workspace') || e.target === $id('hero')) {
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
		myNewTabWE.renderSearch();
		myNewTabWE.renderSites();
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
