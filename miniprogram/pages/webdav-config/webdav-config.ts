// pages/webdav-config/webdav-config.ts
// WebDAV 配置、凭据管理、连接测试、云端备份与恢复。
import { toastInfo, toastSuccess, errorMessage } from '../../utils/toast'
import type { WebDavConfig } from '../../services/webdav-client'
import {
  checkWebDavConnection,
  uploadWebDavBackup,
  previewLatestWebDavBackup,
  restoreWebDavBackupPreview,
} from '../../services/webdav-backup-service'
import type { WebDavRestorePreview } from '../../services/webdav-backup-service'
import type { BackupSummary } from '../../services/backup-service'
import { getStorage, setStorage, removeStorage } from '../../storage/local-storage'
import { STORAGE_KEYS } from '../../constants/storage-keys'
import { ROUTES } from '../../constants/routes'
import { formatDateTime } from '../../utils/date'

const DEFAULT_SERVER = 'https://dav.jianguoyun.com/dav/'
const DEFAULT_REMOTE_DIR = 'PurchaseArchive/'

function validHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(value)
}

function normalizeRemoteDir(value: string): string {
  return value.trim().replace(/^\/+|\/+$/g, '')
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

Page({
  data: {
    serverUrl: DEFAULT_SERVER,
    remoteDir: DEFAULT_REMOTE_DIR,
    username: '',
    appPassword: '',
    remember: false,
    hasSavedCredentials: false,
    saving: false,
    testing: false,
    uploading: false,
    restoring: false,
    previewing: false,
    cloudStatus: '',
    cloudStatusOk: false,
    lastBackupText: '',
    previewStatus: '',
    previewErrors: [] as string[],
    previewSummary: null as BackupSummary | null,
    previewFileName: '',
    previewExportedAtText: '',
    previewSizeText: '',
    previewSchemaText: '',
    previewShaText: '',
  },

  /** 已通过校验、等待确认恢复的云端备份（文本不放入 data，避免大对象进入渲染层） */
  pendingRestore: null as WebDavRestorePreview | null,
  /** 确认弹窗打开期间锁定，防止快速双击弹出多个弹窗 */
  restoreConfirming: false,
  /** 预览请求令牌：配置变更或重复点击时丢弃过期结果 */
  previewToken: 0,

  onLoad() {
    const remember = getStorage<boolean>(STORAGE_KEYS.webdavRemember) === true
    if (!remember) {
      removeStorage(STORAGE_KEYS.webdavAuth)
      return
    }
    const saved = getStorage<Partial<WebDavConfig>>(STORAGE_KEYS.webdavAuth)
    if (!saved) {
      setStorage(STORAGE_KEYS.webdavRemember, false)
      return
    }
    this.setData({
      remember: true,
      hasSavedCredentials: true,
      serverUrl: typeof saved.serverUrl === 'string' ? saved.serverUrl : DEFAULT_SERVER,
      remoteDir: typeof saved.remoteDir === 'string' ? saved.remoteDir : DEFAULT_REMOTE_DIR,
      username: typeof saved.username === 'string' ? saved.username : '',
      appPassword: typeof saved.appPassword === 'string' ? saved.appPassword : '',
    })
  },

  onServerChange(e: WechatMiniprogram.CustomEvent) {
    this.clearPreview()
    this.setData({ serverUrl: (e.detail.value as string) ?? '' })
  },

  onRemoteDirChange(e: WechatMiniprogram.CustomEvent) {
    this.clearPreview()
    this.setData({ remoteDir: (e.detail.value as string) ?? '' })
  },

  onUsernameChange(e: WechatMiniprogram.CustomEvent) {
    this.clearPreview()
    this.setData({ username: (e.detail.value as string) ?? '' })
  },

  onPasswordChange(e: WechatMiniprogram.CustomEvent) {
    this.clearPreview()
    this.setData({ appPassword: (e.detail.value as string) ?? '' })
  },

  onRememberChange(e: WechatMiniprogram.CustomEvent) {
    this.clearPreview()
    const remember = e.detail.value === true
    this.setData({ remember })
    setStorage(STORAGE_KEYS.webdavRemember, remember)
    if (!remember) {
      removeStorage(STORAGE_KEYS.webdavAuth)
      this.setData({ hasSavedCredentials: false })
      toastInfo('已删除本地保存的凭据')
    }
  },

  buildConfig(): WebDavConfig | null {
    const serverUrl = this.data.serverUrl.trim()
    const remoteDir = normalizeRemoteDir(this.data.remoteDir)
    const username = this.data.username.trim()
    const appPassword = this.data.appPassword
    if (!validHttpsUrl(serverUrl)) {
      toastInfo('服务器地址必须使用有效 HTTPS URL')
      return null
    }
    if (!remoteDir || remoteDir.split('/').some((part) => !part || part === '.' || part === '..')) {
      toastInfo('请填写有效的预建远程目录')
      return null
    }
    if (!username || !appPassword) {
      toastInfo('请填写账号和应用密码')
      return null
    }
    this.setData({ serverUrl, remoteDir, username })
    return { serverUrl, remoteDir, username, appPassword }
  },

  onSaveTap() {
    if (this.data.saving) return
    const config = this.buildConfig()
    if (!config) return
    this.setData({ saving: true })
    try {
      setStorage(STORAGE_KEYS.webdavRemember, this.data.remember)
      if (this.data.remember) {
        setStorage(STORAGE_KEYS.webdavAuth, config)
      } else {
        removeStorage(STORAGE_KEYS.webdavAuth)
      }
      this.setData({ hasSavedCredentials: this.data.remember })
      toastInfo(this.data.remember ? '配置与凭据已保存' : '配置仅保留在本页内存')
    } catch {
      toastInfo('配置保存失败')
    } finally {
      this.setData({ saving: false })
    }
  },

  async onTestConnectionTap() {
    if (this.isBusy()) return
    const config = this.buildConfig()
    if (!config) return
    this.setData({ testing: true, cloudStatus: '正在测试连接…', cloudStatusOk: false })
    try {
      const result = await checkWebDavConnection(config)
      this.setData({
        cloudStatus: result.message,
        cloudStatusOk: result.ok,
      })
    } catch (error) {
      this.setData({
        cloudStatus: errorMessage(error),
        cloudStatusOk: false,
      })
    } finally {
      this.setData({ testing: false })
    }
  },

  async onUploadTap() {
    if (this.isBusy()) return
    const config = this.buildConfig()
    if (!config) return
    this.setData({ uploading: true, cloudStatus: '正在上传 WebDAV 备份…', cloudStatusOk: false })
    try {
      const result = await uploadWebDavBackup(config)
      this.setData({
        cloudStatus: `WebDAV 备份完成，SHA-256 校验一致，${formatBytes(result.size)}`,
        cloudStatusOk: true,
        lastBackupText: `有效 ${result.activeItems} 条 / 回收站 ${result.deletedItems} 条 / 分类 ${result.categories} 个`,
      })
      toastSuccess('WebDAV 备份完成')
    } catch (error) {
      this.setData({
        cloudStatus: errorMessage(error),
        cloudStatusOk: false,
      })
    } finally {
      this.setData({ uploading: false })
    }
  },

  /** 第一步：读取最新云端备份并校验，通过后等待用户二次确认 */
  async onRestoreTap() {
    if (this.isBusy()) return
    const config = this.buildConfig()
    if (!config) return
    const token = ++this.previewToken
    this.pendingRestore = null
    this.setData({
      previewing: true,
      previewStatus: '正在读取并校验最新 WebDAV 备份…',
      previewErrors: [],
      previewSummary: null,
      previewFileName: '',
      previewExportedAtText: '',
      previewSizeText: '',
      previewSchemaText: '',
      previewShaText: '',
      cloudStatus: '',
      cloudStatusOk: false,
    })
    try {
      const preview = await previewLatestWebDavBackup(config)
      if (token !== this.previewToken) return
      this.pendingRestore = preview
      this.setData({
        previewing: false,
        previewStatus: '校验通过，请确认影响范围后恢复',
        previewErrors: [],
        previewSummary: preview.summary,
        previewFileName: preview.entry.fileName,
        previewExportedAtText: formatDateTime(preview.entry.exportedAt),
        previewSizeText: formatBytes(preview.entry.size),
        previewSchemaText: `v${preview.entry.schemaVersion}`,
        previewShaText: preview.entry.sha256.slice(0, 8),
      })
    } catch (error) {
      if (token !== this.previewToken) return
      this.setData({
        previewing: false,
        previewStatus: '校验失败，未修改本地数据',
        previewErrors: [errorMessage(error)],
        previewSummary: null,
      })
    }
  },

  /** 第二步：二次确认后整库覆盖 */
  onConfirmRestoreTap() {
    const preview = this.pendingRestore
    if (!preview || this.restoreConfirming || this.isBusy()) return
    const { entry, summary } = preview
    this.restoreConfirming = true
    wx.showModal({
      title: '确认整库恢复',
      content:
        `将用 WebDAV 备份 ${entry.fileName}（${formatDateTime(entry.exportedAt)}）整库覆盖当前本地数据：` +
        `有效物品 ${summary.activeItems} 件、回收站 ${summary.deletedItems} 件、分类 ${summary.categories} 个。` +
        '恢复前会自动保存当前数据库保护点。',
      confirmText: '确认恢复',
      confirmColor: '#D54941',
      success: (res) => {
        if (res.confirm) this.doRestore(preview)
      },
      complete: () => {
        this.restoreConfirming = false
      },
    })
  },

  async doRestore(preview: WebDavRestorePreview) {
    this.setData({ restoring: true, cloudStatus: '正在整库恢复 WebDAV 备份…', cloudStatusOk: false })
    try {
      const entry = await restoreWebDavBackupPreview(preview)
      this.pendingRestore = null
      this.setData({
        cloudStatus: `已恢复 WebDAV 备份：${entry.fileName}`,
        cloudStatusOk: true,
        lastBackupText: `有效 ${entry.activeItems} 条 / 回收站 ${entry.deletedItems} 条 / 分类 ${entry.categories} 个`,
      })
      this.clearPreview()
      toastSuccess('WebDAV 恢复完成')
    } catch (error) {
      this.setData({
        cloudStatus: errorMessage(error),
        cloudStatusOk: false,
      })
    } finally {
      this.setData({ restoring: false })
    }
  },

  /** 清空校验卡片，并让进行中的预览请求结果失效 */
  clearPreview() {
    this.previewToken += 1
    this.pendingRestore = null
    const hasPreview =
      this.data.previewing ||
      this.data.previewStatus !== '' ||
      this.data.previewFileName !== '' ||
      this.data.previewSummary !== null
    if (!hasPreview) return
    this.setData({
      previewing: false,
      previewStatus: '',
      previewErrors: [],
      previewSummary: null,
      previewFileName: '',
      previewExportedAtText: '',
      previewSizeText: '',
      previewSchemaText: '',
      previewShaText: '',
    })
  },

  isBusy(): boolean {
    return this.data.saving || this.data.testing || this.data.uploading || this.data.restoring || this.data.previewing
  },

  onClearTap() {
    wx.showModal({
      title: '清除授权信息',
      content: '将清空本页账号和应用密码，并删除本地保存的凭据。服务器和远程目录保留。',
      confirmText: '清除',
      confirmColor: '#D54941',
      success: (res) => {
        if (!res.confirm) return
        removeStorage(STORAGE_KEYS.webdavAuth)
        setStorage(STORAGE_KEYS.webdavRemember, false)
        this.setData({
          username: '',
          appPassword: '',
          remember: false,
          hasSavedCredentials: false,
        })
        toastInfo('授权信息已清除')
      },
    })
  },

  onPrivacyTap() {
    wx.navigateTo({ url: ROUTES.privacy })
  },
})
