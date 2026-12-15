/**************************************************
*	myNewTab WE by sakuyaa & GreyRaphael
*
*	https://github.com/GreyRaphael/myNewTabWE
**************************************************/
'use strict';

const ext = globalThis.browser ?? globalThis.chrome;
const $id = id => document.getElementById(id);

const ICON_PALETTE = [
	'#3B82F6', '#0EA5E9', '#10B981', '#14B8A6',
	'#6366F1', '#8B5CF6', '#EC4899', '#F43F5E',
	'#F97316', '#D97706', '#64748B', '#059669'
];

const BUILTIN_SEARCH_ENGINES = [
	{ id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', color: '#4285F4', badge: 'G' },
	{ id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', color: '#008373', badge: 'B' },
	{ id: 'github', name: 'GitHub', url: 'https://github.com/search?q=%s', color: '#24292F', badge: 'GH' },
	{ id: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd=%s', color: '#2932E1', badge: '百' },
	{ id: 'bilibili', name: 'Bilibili', url: 'https://search.bilibili.com/all?keyword=%s', color: '#FB7299', badge: 'B站' },
	{ id: 'zhihu', name: '知乎', url: 'https://www.zhihu.com/search?q=%s', color: '#0066FF', badge: '知' }
];

const DEFAULT_CONFIG = {
	config: {
		autoChange: true,   //自动切换壁纸
		autoDownload: false,   //自动下载壁纸
		bingMaxHistory: 15,   //最大历史天数，可设置[2, 15]
		downloadDir: 'bingImg',   //相对于浏览器下载文件夹的目录
		newTabOpen: true,   //是否新标签页打开导航链接
		title: '我的主页',   //网页标题
		useBigImage: 2,   //bing图片的尺寸，0为默认的1366x768，1为1920x1080，2为UHD
		theme: 'auto',   //主题预设：auto | dark | light
		navLayout: 'grid',   //导航布局：grid | list
		showClock: true,   //显示实时时钟
		showSearch: true,   //显示顶部搜索栏
		searchEngine: 'google',   //当前搜索引擎 id
		searchEngines: BUILTIN_SEARCH_ENGINES,   //搜索引擎列表
		enableSync: false   //浏览器原生云同步
	},
	sites: [],
	countdowns: [],
	notes: {
		text: '',
		todos: []
	}
};

function generateId() {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function hashColor(text) {
	const str = String(text || 'site');
	let hash = 0;
	for (let i = 0; i < str.length; i++) {
		hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
	}
	return ICON_PALETTE[Math.abs(hash) % ICON_PALETTE.length];
}

function getGlyph(title, url) {
	const trimmed = String(title || '').trim();
	if (trimmed) {
		const ch = Array.from(trimmed)[0];
		return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
	}
	try {
		const host = new URL(url).hostname.replace(/^www\./i, '');
		if (host) {
			return host[0].toUpperCase();
		}
	} catch {}
	return '?';
}

function createLetterIcon(label, bgColor, className = 'site-icon') {
	const span = document.createElement('span');
	span.className = `${className} letter-icon`;
	span.style.backgroundColor = bgColor || hashColor(label);
	span.textContent = label || '?';
	return span;
}

function createSiteIconElement(site, className = 'site-icon') {
	const glyph = getGlyph(site?.title, site?.url);
	const bgColor = hashColor(site?.title || site?.url);
	if (site?.icon) {
		const img = document.createElement('img');
		img.className = className;
		img.alt = '';
		img.src = site.icon;
		img.addEventListener('error', () => {
			img.replaceWith(createLetterIcon(glyph, bgColor, className));
		}, { once: true });
		return img;
	}
	return createLetterIcon(glyph, bgColor, className);
}

function cloneDefaultEngines() {
	return BUILTIN_SEARCH_ENGINES.map(engine => ({ ...engine }));
}

function sanitizeEngines(engines) {
	if (!Array.isArray(engines)) {
		return cloneDefaultEngines();
	}
	const list = [];
	const seenIds = new Set();
	for (const item of engines) {
		if (!item || typeof item !== 'object') {
			continue;
		}
		const name = String(item.name || '').trim();
		const url = String(item.url || '').trim();
		if (!name || !/^https?:\/\//i.test(url) || !url.includes('%s')) {
			continue;
		}
		let id = String(item.id || '').trim() || generateId();
		if (seenIds.has(id)) {
			id = generateId();
		}
		seenIds.add(id);
		list.push({
			id,
			name,
			url,
			color: /^#[0-9a-f]{3,8}$/i.test(String(item.color || '')) ? item.color : hashColor(name),
			badge: String(item.badge || '').trim().slice(0, 3) || getGlyph(name, url)
		});
	}
	return list.length ? list : cloneDefaultEngines();
}

function pickConfig(raw) {
	const merged = {
		...DEFAULT_CONFIG.config,
		searchEngines: cloneDefaultEngines()
	};
	if (raw && typeof raw === 'object') {
		for (const key of Object.keys(DEFAULT_CONFIG.config)) {
			if (raw[key] !== undefined && key !== 'searchEngines') {
				merged[key] = raw[key];
			}
		}
		merged.searchEngines = sanitizeEngines(raw.searchEngines);
	}
	if (!['auto', 'dark', 'light'].includes(merged.theme)) {
		merged.theme = 'auto';
	}
	if (!['grid', 'list'].includes(merged.navLayout)) {
		merged.navLayout = 'grid';
	}
	const maxHistory = parseInt(merged.bingMaxHistory, 10);
	merged.bingMaxHistory = Number.isNaN(maxHistory) || maxHistory < 2 || maxHistory > 15 ? 15 : maxHistory;
	const imgSize = parseInt(merged.useBigImage, 10);
	merged.useBigImage = [0, 1, 2].includes(imgSize) ? imgSize : 2;
	merged.autoChange = Boolean(merged.autoChange);
	merged.autoDownload = Boolean(merged.autoDownload);
	merged.newTabOpen = Boolean(merged.newTabOpen);
	merged.showClock = Boolean(merged.showClock);
	merged.showSearch = Boolean(merged.showSearch);
	merged.enableSync = Boolean(merged.enableSync);
	merged.title = typeof merged.title === 'string' ? merged.title : DEFAULT_CONFIG.config.title;
	merged.downloadDir = typeof merged.downloadDir === 'string' ? merged.downloadDir : DEFAULT_CONFIG.config.downloadDir;
	if (!merged.searchEngines.some(e => e.id === merged.searchEngine)) {
		merged.searchEngine = merged.searchEngines[0].id;
	}
	return merged;
}

function sanitizeSites(rawSites) {
	if (!Array.isArray(rawSites)) {
		return [];
	}
	return rawSites
		.filter(group => group && typeof group === 'object')
		.map(group => ({
			name: String(group.name ?? ''),
			list: Array.isArray(group.list)
				? group.list
					.filter(site => site && typeof site === 'object')
					.map(site => ({
						title: String(site.title ?? ''),
						url: String(site.url ?? ''),
						icon: String(site.icon ?? '')
					}))
				: []
		}));
}

function sanitizeCountdowns(rawList) {
	if (!Array.isArray(rawList)) {
		return [];
	}
	return rawList
		.filter(item => item && typeof item === 'object')
		.map(item => ({
			id: String(item.id || generateId()),
			title: String(item.title || '').trim(),
			date: String(item.date || '').trim(),
			repeatYearly: Boolean(item.repeatYearly)
		}))
		.filter(item => item.title && /^\d{4}-\d{2}-\d{2}$/.test(item.date));
}

function sanitizeNotes(rawNotes) {
	return {
		text: typeof rawNotes?.text === 'string' ? rawNotes.text : '',
		todos: Array.isArray(rawNotes?.todos)
			? rawNotes.todos
				.filter(t => t && typeof t === 'object' && typeof t.text === 'string')
				.map(t => ({
					id: String(t.id || generateId()),
					text: t.text,
					done: Boolean(t.done)
				}))
			: []
	};
}

let currentThemeMode = 'auto';
let themeMediaListenerBound = false;

function applyTheme(theme) {
	currentThemeMode = ['auto', 'dark', 'light'].includes(theme) ? theme : 'auto';
	const mq = typeof window !== 'undefined' && window.matchMedia
		? window.matchMedia('(prefers-color-scheme: dark)')
		: null;
	const resolve = () => {
		if (currentThemeMode === 'dark' || currentThemeMode === 'light') {
			return currentThemeMode;
		}
		return mq?.matches ? 'dark' : 'light';
	};
	document.documentElement.dataset.theme = resolve();
	if (mq && !themeMediaListenerBound) {
		themeMediaListenerBound = true;
		mq.addEventListener('change', () => {
			if (currentThemeMode === 'auto') {
				document.documentElement.dataset.theme = mq.matches ? 'dark' : 'light';
			}
		});
	}
}

function notify(message, title = 'myNewTab WE') {
	return ext.notifications.create('', {
		type: 'basic',
		message: String(message),
		title: title || 'myNewTab WE',
		iconUrl: ext.runtime.getURL('image/icon-128.png')
	}).catch(e => {
		console.error('通知发送失败：', e);
	});
}

async function getStoredData() {
	const storage = await ext.storage.local.get(DEFAULT_CONFIG);
	return {
		config: pickConfig(storage.config),
		sites: sanitizeSites(storage.sites),
		countdowns: sanitizeCountdowns(storage.countdowns),
		notes: sanitizeNotes(storage.notes)
	};
}

async function saveStoredData(partial, { skipSync = false } = {}) {
	await ext.storage.local.set(partial);
	if (!skipSync && typeof syncManager !== 'undefined') {
		syncManager.schedulePush();
	}
}

function sanitizeDownloadDir(dir) {
	return String(dir || '')
		.replace(/\\/g, '/')
		.split('/')
		.map(part => part.replace(/[<>:"|?*\x00-\x1f]/g, '').trim())
		.filter(part => part && part !== '.' && part !== '..')
		.join('/');
}

async function fetchSiteIcon(rawUrl) {
	let targetUrl;
	try {
		targetUrl = new URL(String(rawUrl || '').trim());
		if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
			throw new Error('Unsupported protocol');
		}
	} catch {
		throw new Error('不是标准http网址');
	}

	// 必须在首次 await 网络请求前于用户手势内申请权限
	const originPattern = `${targetUrl.protocol}//${targetUrl.hostname}/*`;
	const granted = await ext.permissions.request({ origins: [originPattern] });
	if (!granted) {
		throw new Error('需要授予访问该站点的权限才能自动获取图标');
	}

	const fallbackIconUrl = `${targetUrl.origin}/favicon.ico`;
	let iconUrl = fallbackIconUrl;

	try {
		const pageRes = await fetch(targetUrl.href);
		if (pageRes.ok) {
			const html = await pageRes.text();
			const doc = new DOMParser().parseFromString(html, 'text/html');
			const iconEl = doc.querySelector('link[rel~="icon"], link[rel="shortcut icon"]');
			const rawHref = iconEl?.getAttribute('href')?.trim();
			if (rawHref) {
				iconUrl = new URL(rawHref, pageRes.url || targetUrl.href).href;
			} else {
				console.log(targetUrl.href + ' 没有指定图标，尝试获取favicon.ico');
			}
		}
	} catch (e) {
		console.log('解析页面图标失败，尝试获取favicon.ico：', e);
	}

	let iconRes;
	try {
		iconRes = await fetch(iconUrl);
		if (!iconRes.ok && iconUrl !== fallbackIconUrl) {
			iconRes = await fetch(fallbackIconUrl);
		}
	} catch (e) {
		if (iconUrl !== fallbackIconUrl) {
			iconRes = await fetch(fallbackIconUrl);
		} else {
			throw e;
		}
	}

	if (!iconRes.ok) {
		throw new Error(`${iconRes.status} ${iconRes.statusText}`.trim());
	}

	const blob = await iconRes.blob();
	return await new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result);
		reader.onerror = () => reject(reader.error || new Error('读取图标失败'));
		reader.readAsDataURL(blob);
	});
}
