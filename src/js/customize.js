/**************************************************
* 	myNewTabWE by sakuyaa.
*	
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

//最近修改过默认css文件的扩展版本，只针对主页
const LAST_MODIFY_CSS_VERSION = '2.0.0';

let myNewTabWE = {
	css: {
		version: 0,
		index: ''
	},
	defaultCss: {   //默认css
		index: ''
	},
	
	//获取参数
	getStorage: async () => {
		try {
			const storage = await getStoredData();
			myNewTabWE.css = storage.css;
		} catch (e) {
			notify(e, '获取定制css内容失败');
			throw e;
		}
	},
	
	initConf: async () => {
		if (myNewTabWE.css.index) {   //存在定制css
			if (LAST_MODIFY_CSS_VERSION != myNewTabWE.css.version) {
				$id('tips').textContent = '此扩展的默认css相对于定制主页时的默认css有改动，请检查定制css是否需要更新';
			}
		}
		try {
			let response = await fetch('../css/index.css');   //读取默认css
			myNewTabWE.defaultCss.index = (await response.text()).replace(/^\/\*[\s\S]*?\*{50}\/\r?\n/, '');   //去除文件头备注
		} catch (e) {
			notify(e, '读取默认css失败');
		}
		if (myNewTabWE.css.index) {
			$id('index-css').value = myNewTabWE.css.index;
			myNewTabWE.adjustRows($id('index-css'));
		} else {
			$id('index-css').value = '';   //刷新后不自动填写
		}
	},
	initEvent: () => {
		$id('index-save').addEventListener('click', () => {
			myNewTabWE.css.version = $id('index-css').value == '' ? 0 : LAST_MODIFY_CSS_VERSION;
			myNewTabWE.css.index = $id('index-css').value;
			ext.storage.local.set({css: myNewTabWE.css}).then(null, e => {
				notify(e, '设置定制css内容失败');
			});
		});
		$id('index-default').addEventListener('click', () => {
			if (!$id('index-css').value || confirm('是否加载默认css？')) {
				$id('index-css').value = myNewTabWE.defaultCss.index;
				myNewTabWE.adjustRows($id('index-css'));
			}
		});
		$id('index-css').addEventListener('input', e => {
			myNewTabWE.adjustRows(e.target);
		});
		
		//文本框输入Tab
		$id('index-css').addEventListener('keydown', e => {
			if (e.key == 'Tab') {
				e.preventDefault();
				let start = e.target.selectionStart;
				e.target.value = e.target.value.substring(0, start) + '\t' +
					e.target.value.substring(e.target.selectionEnd);
				e.target.setSelectionRange(start + 1, start + 1);
			}
		});
	},
	
	init: () => {
		myNewTabWE.initConf();
		myNewTabWE.initEvent();
	},
	
	//自动调整文本框行数
	adjustRows: textarea => {
		textarea.rows = textarea.value.split('\n').length;
	}
};

myNewTabWE.getStorage().then(myNewTabWE.init, () => {});
