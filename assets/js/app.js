/**
 * Office文档管理器 - 前端应用主逻辑
 * 集成 IndexedDB 本地文档库、ONLYOFFICE 离线组件及 WebAssembly 流式解压运行
 */

import { docDB } from './db.js';
import { getDocumentType, getFileExt } from './file-types.js';
import { DOCS_API } from './release.js';

const DOC_MARKS = {
  word: ['card-word', 'W'],
  cell: ['card-excel', 'X'],
  slide: ['card-ppt', 'P'],
  pdf: ['card-pdf', 'PDF'],
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 KB';
  if (bytes < 1024) return bytes + ' Bytes';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function formatDateTime(timestamp) {
  if (!timestamp) return '未知时间';
  const date = new Date(timestamp);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
}

class AppManager {
  constructor() {
    this.currentEditor = null;
    this.activeDocId = null;

    this.initElements();
    this.bindEvents();
    this.initRecentDocuments();
  }

  initElements() {
    // 容器与视图
    this.mainWrapper = document.getElementById('main-wrapper');
    this.editorContainer = document.getElementById('editor-container');
    this.editorFrame = document.getElementById('editor-frame');
    this.loadingMask = document.getElementById('loading-mask');
    this.loadingTitle = document.getElementById('loading-title');
    this.loadingSubtitle = document.getElementById('loading-subtitle');
    this.toastEl = document.getElementById('toast');

    // 顶部与状态
    this.docTitleEl = document.getElementById('editor-doc-title');
    this.saveStatusEl = document.getElementById('save-status');

    // 按钮与输入
    this.btnBack = document.getElementById('btn-back');
    this.btnSave = document.getElementById('btn-save');
    this.btnDownload = document.getElementById('btn-download');
    this.fileInput = document.getElementById('file-input');
    this.btnSelectFile = document.getElementById('btn-select-file');
    this.dropzone = document.getElementById('dropzone');
    this.urlInput = document.getElementById('url-input');
    this.recentListEl = document.getElementById('recent-list');
  }

  bindEvents() {
    // 4个新建卡片点击
    document.querySelectorAll('.create-card').forEach((card) => {
      card.addEventListener('click', () => {
        const type = card.getAttribute('data-type');
        this.createNewDocument(type);
      });
    });

    // 选择本地文件
    for (const button of [this.btnSelectFile, this.dropzone]) {
      button.addEventListener('click', () => this.fileInput.click());
    }
    this.fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        this.openLocalFile(file);
        this.fileInput.value = '';
      }
    });

    // 拖拽文件到 dropzone
    ['dragenter', 'dragover'].forEach((eventName) => {
      this.dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      this.dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropzone.classList.remove('dragover');
      });
    });

    this.dropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        this.openLocalFile(files[0]);
      }
    });

    document.getElementById('url-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const url = new URL(this.urlInput.value);
      if (!['http:', 'https:'].includes(url.protocol)) {
        this.urlInput.setCustomValidity('请输入以 http:// 或 https:// 开头的链接。');
        this.urlInput.reportValidity();
        return;
      }
      this.openUrlDocument(url.href);
    });
    this.urlInput.addEventListener('input', () => this.urlInput.setCustomValidity(''));

    // 编辑器导航栏按钮
    this.btnBack.addEventListener('click', () => this.closeEditor());

    this.btnSave.addEventListener('click', () => this.requestExport(false));
    this.btnDownload.addEventListener('click', () => this.requestExport(true));
  }

  async requestExport(download) {
    const editor = this.currentEditor;
    if (!editor) return;
    try {
      const record = await docDB.getDocument(this.activeDocId);
      if (this.currentEditor !== editor) return;
      if (!this.saveStatusEl.hasAttribute('data-dirty') && record?.data) {
        if (download) this.runtime.downloadFile(record.data, record.title);
        else this.showToast('已保存到本地工作台');
        return;
      }
      this.server.downloadOnSave = download;
      editor.downloadAs({ fileType: this.server.fileType });
    } catch (err) {
      this.server.downloadOnSave = true;
      this.showToast('无法生成文件：' + err.message);
    }
  }

  showLoading(title, subtitle = '正在准备文档编辑器') {
    this.loadingTitle.textContent = title;
    this.loadingSubtitle.textContent = subtitle;
    this.loadingMask.hidden = false;
  }

  hideLoading() {
    this.loadingMask.hidden = true;
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
      this.toastEl.textContent = '';
    }, 2800);
  }

  setSaveStatus(saved = true) {
    this.saveStatusEl.textContent = saved ? '已保存' : '有未保存的更改';
    this.saveStatusEl.toggleAttribute('data-dirty', !saved);
  }

  /**
   * 初始化最近文档（默认为空，清理历史预置种子数据）
   */
  async initRecentDocuments() {
    try {
      const docs = await docDB.getAllDocuments();
      this.renderRecentDocuments(docs.filter(({ id }) => !String(id).startsWith('seed-')));
    } catch (err) {
      this.recentListEl.replaceChildren(element('p', 'list-status', '暂时无法读取本地文件记录。'));
      console.error(err);
    }
  }

  renderRecentDocuments(docs) {
    this.recentListEl.replaceChildren();
    if (!docs.length) {
      const state = element('div', 'empty-state');
      const text = document.createElement('span');
      state.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg>';
      text.append(element('strong', '', '暂无最近文件'), element('small', '', '新建或打开的文件会显示在这里。'));
      state.append(text);
      this.recentListEl.append(state);
      return;
    }
    for (const item of docs) {
      const row = element('div', 'recent-item');
      const main = element('div', 'item-main');
      const ext = (item.fileType || getFileExt(item.title) || '').toLowerCase();
      const [tint, letter] = DOC_MARKS[getDocumentType(ext)] || ['', ''];
      const mark = element('span', 'file-mark ' + tint, ext.toUpperCase() || letter || '文件');
      mark.setAttribute('aria-hidden', 'true');
      const info = element('div', 'item-info');
      const name = element('div', 'item-name', item.title);
      name.title = item.title;
      info.append(name, element('div', 'item-meta', [
        item.size ? formatFileSize(item.size) : '', item.updatedAt ? formatDateTime(item.updatedAt) : '',
      ].filter(Boolean).join(' · ')));
      main.append(mark, info);

      const actions = element('div', 'item-actions');
      const open = element('button', 'secondary btn-action-open', '打开');
      const remove = element('button', 'secondary btn-action-delete', '移除');
      open.setAttribute('aria-label', '打开 ' + item.title);
      remove.setAttribute('aria-label', '从本地工作台移除 ' + item.title);
      open.addEventListener('click', () => this.openRecentDocument(item.id));
      remove.addEventListener('click', async () => {
        if (!window.confirm('从工作台移除“' + item.title + '”？此操作会删除浏览器保存的副本。')) return;
        try {
          await docDB.deleteDocument(item.id);
          await this.initRecentDocuments();
          this.showToast('已从本地工作台移除文件');
        } catch (err) {
          this.showToast('无法移除文件：' + err.message);
        }
      });
      actions.append(open, remove);
      row.append(main, actions);
      this.recentListEl.append(row);
    }
  }

  async ensureRuntime() {
    if (this.server) return;
    this.runtime = await import('./editor-runtime.js');
    this.server = new this.runtime.EditorServer({
      onSaveDocument: (doc) => this.handleDocumentSaved(doc),
    });
  }

  beginOpen(title, subtitle) {
    if (!this.loadingMask.hidden || this.currentEditor) return false;
    this.returnFocus = document.activeElement;
    this.showLoading(title, subtitle);
    return true;
  }

  /**
   * 新建文档并打开
   */
  async createNewDocument(type) {
    if (!this.beginOpen('正在新建文档…')) return;
    try {
      await this.ensureRuntime();
      this.server.openNew(type);
      const doc = this.server.getDocument();

      // 在 IndexedDB 中登记该新文档
      const initialRecord = await docDB.saveDocument({
        title: doc.title,
        fileType: doc.fileType,
        data: type === 'pdf' ? this.server.sourceData : null,
        updatedAt: Date.now(),
        createdAt: Date.now(),
      });
      this.activeDocId = initialRecord.id;

      await this.launchEditor();
    } catch (err) {
      this.hideLoading();
      this.showToast('创建文档失败: ' + err.message);
      console.error(err);
    }
  }

  /**
   * 打开本地选择的文件
   */
  async openLocalFile(file) {
    if (!this.beginOpen('正在打开本地文件…', file.name)) return;
    try {
      await this.ensureRuntime();
      const buffer = await file.arrayBuffer();
      const ext = getFileExt(file.name) || 'docx';

      await this.server.openBinary(buffer, file.name, ext);

      // 保存到 IndexedDB
      const record = await docDB.saveDocument({
        title: file.name,
        fileType: ext,
        size: file.size,
        updatedAt: file.lastModified || Date.now(),
        createdAt: Date.now(),
        data: buffer,
      });
      this.activeDocId = record.id;

      await this.launchEditor();
    } catch (err) {
      this.hideLoading();
      this.showToast('打开文件失败: ' + err.message);
      console.error(err);
    }
  }

  /**
   * 打开网络链接文档
   */
  async openUrlDocument(url) {
    if (!this.beginOpen('正在导入链接中的文件…')) return;
    try {
      await this.ensureRuntime();
      await this.server.openUrl(url);
      const doc = this.server.getDocument();
      const record = await docDB.saveDocument({
        title: doc.title,
        fileType: doc.fileType,
        data: this.server.sourceData,
      });
      this.activeDocId = record.id;

      await this.launchEditor();
    } catch (err) {
      this.hideLoading();
      this.showToast('无法打开网络文档: ' + err.message);
      console.error(err);
    }
  }

  /**
   * 从 IndexedDB 打开最近文档
   */
  async openRecentDocument(id) {
    if (!this.beginOpen('正在读取本地记录…')) return;
    try {
      await this.ensureRuntime();
      const record = await docDB.getDocument(id);
      if (!record) {
        throw new Error('未找到该文档记录');
      }

      this.activeDocId = id;
      if (record.data) {
        await this.server.openBinary(record.data, record.title, record.fileType);
      } else {
        // 如果未存二进制，则按文件类型打开新建空模板
        this.server.openNew(record.fileType || 'docx');
      }

      await this.launchEditor();
    } catch (err) {
      this.hideLoading();
      this.showToast('打开历史文档失败: ' + err.message);
      console.error(err);
    }
  }

  /**
   * 启动并挂载 ONLYOFFICE 编辑器实例
   */
  async launchEditor() {
    const doc = this.server.getDocument();
    const user = this.server.getUser();
    const documentType = getDocumentType(doc.fileType);

    this.docTitleEl.textContent = doc.title;
    this.setSaveStatus(true);

    await this.ensureDocsApi();

    // 切换视图到编辑器
    this.mainWrapper.hidden = true;
    this.editorContainer.hidden = false;

    const { MockSocket, io, createXHRProxy, createFetchProxy, isExtendedPdfFile } = this.runtime;

    MockSocket.on('connect', this.server.handleConnect);
    MockSocket.on('disconnect', this.server.handleDisconnect);

    const placeholder = document.createElement('div');
    placeholder.id = 'editor-placeholder';
    this.editorFrame.replaceChildren(placeholder);

    const onAppReady = () => {
      console.log('[AppManager] ONLYOFFICE onAppReady 触发，注入 Iframe 代理...');
      const iframe = document.querySelector('iframe[name="frameEditor"]');
      if (!iframe) return;
      const win = iframe.contentWindow;
      if (!win) return;

      const xhr = createXHRProxy(win.XMLHttpRequest, win);
      const fetchProxy = createFetchProxy(win, win);
      const _Worker = win.Worker;

      xhr.use((req) => this.server.handleRequest(req));
      fetchProxy.use((req) => this.server.handleRequest(req));

      Object.assign(win, {
        io: io,
        XMLHttpRequest: xhr,
        fetch: fetchProxy,
        Worker: function (url, options) {
          const u = new URL(url, location.origin);
          return new _Worker(u.href.replace(u.origin, location.origin), options);
        },
      });
    };

    if (window.DocsAPI?.DocEditor?.version) {
      this.server.setClient({
        buildVersion: window.DocsAPI.DocEditor.version(),
      });
    }

    // 实例化 DocEditor
    this.currentEditor = new window.DocsAPI.DocEditor('editor-placeholder', {
      document: {
        fileType: doc.fileType,
        key: doc.key,
        title: doc.title,
        url: doc.url,
        // PDF 必须先确定 isForm：原生实现会加载 common 引导帧，
        // 再向服务端 POST /downloadfile/{key} 探测文档是否为扩展 PDF 表单。
        // 静态离线环境没有该接口，这里用相同的签名规则在本地判定，
        // 既保证表单类 PDF 仍进入表单编辑器，也彻底消除该额外请求。
        ...(documentType === 'pdf' ? { isForm: isExtendedPdfFile(this.server.sourceData) } : {}),
        permissions: {
          edit: doc.fileType !== 'pdf',
          chat: false,
          rename: true,
          protect: true,
          review: false,
          print: true,
        },
      },
      documentType: documentType,
      editorConfig: {
        lang: 'zh-CN',
        coEditing: {
          mode: 'fast',
          change: false,
        },
        user: {
          ...user,
        },
        customization: {
          uiTheme: 'default',
          // 编辑器默认的“帮助/反馈”入口会跳转到 onlyoffice.com（helpcenter / feedback / support），
          // 本项目全部资源与页面都走自己的域名，这里关闭这两个纯外部跳转的入口。
          // 需要恢复时删掉下面两行即可。
          help: false,
          feedback: false,
          plugins: false,
          features: {
            spellcheck: {
              change: false,
            },
          },
        },
      },
      events: {
        onAppReady: () => {
          onAppReady();
        },
        onDocumentReady: () => {
          console.log('[AppManager] 文档渲染完毕！');
          this.hideLoading();
          this.btnBack.focus();
        },
        onDocumentStateChange: (e) => {
          if (e.data) {
            this.setSaveStatus(false);
          }
        },
        onError: (err) => {
          console.error('[AppManager] 编辑器报错详情:', JSON.stringify(err), err?.data, err?.message, err?.description);
          this.hideLoading();
          this.showToast('编辑器提示: ' + (err?.data || ''));
        },
      },
      type: 'desktop',
      width: '100%',
      height: '100%',
    });
  }

  /**
   * 文档保存回调（当用户保存或下载时自动持久化到本地数据库）
   */
  async handleDocumentSaved({ title, fileType, data }) {
    console.log('[AppManager] 收到文档保存通知，同步至 IndexedDB:', title);
    try {
      const id = this.activeDocId;
      const previous = id && await docDB.getDocument(id);
      await docDB.saveDocument({
        id,
        createdAt: previous?.createdAt,
        title: title,
        fileType: fileType,
        size: data ? data.byteLength : 0,
        updatedAt: Date.now(),
        data: data,
      });
      if (this.activeDocId === id) this.setSaveStatus(true);
      this.showToast('已保存到本地工作台');
    } catch (e) {
      this.showToast('保存失败：' + e.message);
    }
  }

  /**
   * 关闭编辑器，返回管理器主界面
   */
  async closeEditor() {
    this.showLoading('正在返回文档管理器...');
    try {
      if (this.currentEditor) {
        const { MockSocket } = this.runtime;
        MockSocket.off('connect', this.server.handleConnect);
        MockSocket.off('disconnect', this.server.handleDisconnect);
        try {
          this.currentEditor.destroyEditor?.();
        } catch (e) {}
        this.currentEditor = null;
      }

      this.editorFrame.replaceChildren();
      this.editorContainer.hidden = true;
      this.mainWrapper.hidden = false;
      this.activeDocId = null;
      this.server.downloadOnSave = true;
      if (this.returnFocus?.isConnected) this.returnFocus.focus();

      // 刷新最近文件列表
      await this.initRecentDocuments();
      if (!this.returnFocus?.isConnected) this.btnSelectFile.focus();
    } finally {
      this.hideLoading();
    }
  }

  ensureDocsApi() {
    if (window.DocsAPI?.DocEditor) return Promise.resolve();
    this.apiPromise ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = DOCS_API;
      script.onload = () => window.DocsAPI?.DocEditor ? resolve() : script.onerror();
      script.onerror = () => {
        script.remove();
        this.apiPromise = null;
        reject(new Error('编辑器资源加载失败，请重试'));
      };
      document.head.appendChild(script);
    });
    return this.apiPromise;
  }
}

// 页面加载完成后启动应用
window.addEventListener('DOMContentLoaded', () => {
  window.app = new AppManager();
});
