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
		bingMaxHistory: 8,   //最大历史天数，可设置[2, 8]
		downloadDir: 'bingImg',   //相对于浏览器下载文件夹的目录
		newTabOpen: true,   //是否新标签页打开导航链接
		title: '我的主页',   //网页标题
		useBigImage: 2,   //bing图片的尺寸，0为默认的1366x768，1为1920x1080，2为UHD
		userImage: false,   //使用自定义壁纸
		userImageSrc: ''   //自定义壁纸的URL
	},
	sites: [],
	css: {
		version: 0,
		index: ''
	}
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

async function getStoredData() {
	const storage = await ext.storage.local.get(DEFAULT_CONFIG);
	return {
		config: { ...DEFAULT_CONFIG.config, ...(storage.config || {}) },
		sites: Array.isArray(storage.sites) ? storage.sites : [],
		css: { ...DEFAULT_CONFIG.css, ...(storage.css || {}) }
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
