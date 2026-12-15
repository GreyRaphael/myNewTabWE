/**************************************************
*	myNewTabWE by sakuyaa.
*
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

const ext = globalThis.browser ?? globalThis.chrome;
const $id = id => document.getElementById(id);

const DEFAULT_CONFIG = {
	config: {
		autoChange: true,   //自动切换壁纸
		autoDownload: false,   //自动下载壁纸
		bingMaxHistory: 15,   //最大历史天数，可设置[2, 15]
		downloadDir: 'bingImg',   //相对于浏览器下载文件夹的目录
		newTabOpen: true,   //是否新标签页打开导航链接
		title: '我的主页',   //网页标题
		useBigImage: 2   //bing图片的尺寸，0为默认的1366x768，1为1920x1080，2为UHD
	},
	sites: []
};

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

function pickConfig(raw) {
	const merged = { ...DEFAULT_CONFIG.config };
	if (raw && typeof raw === 'object') {
		for (const key of Object.keys(DEFAULT_CONFIG.config)) {
			if (raw[key] !== undefined) {
				merged[key] = raw[key];
			}
		}
	}
	return merged;
}

async function getStoredData() {
	const storage = await ext.storage.local.get(DEFAULT_CONFIG);
	return {
		config: pickConfig(storage.config),
		sites: Array.isArray(storage.sites) ? storage.sites : []
	};
}

function sanitizeDownloadDir(dir) {
	return String(dir || '')
		.replace(/\\/g, '/')
		.split('/')
		.map(part => part.replace(/[<>:"|?*\x00-\x1f]/g, '').trim())
		.filter(part => part && part !== '.' && part !== '..')
		.join('/');
}
