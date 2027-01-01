# local-od-quota

在 **DSH Go 手机端**、**DSH 桌面版** 和 **DSH 网页版** 显示 OpenDesign 套餐额度的插件。只有当前会话选择 OpenDesign 模型时才显示额度；选择其他平台时不显示两条绿色额度条。

## 功能

- **DSH Go 原生**
  - 输入框下方一个很小的 `OD` 胶囊：当前是 OpenDesign 模型时点开，弹出 5 小时 / 7 天两条绿色额度条、重置倒计时和钱包余额；其他平台点按只提示不显示额度
  - 对话页「插件」里的 `OD 额度` 面板：完整明细、浏览器登录、刷新
  - 支持浏览器设备登录，自动获取 OpenDesign 授权，无需手动复制 Cookie
- **DSH 网页端 / 桌面版**
  - 输入框右侧双绿条额度药丸（5h / 7d）：只跟随当前会话的 OpenDesign 模型显示
  - 设置页 `OpenDesign 额度`：查看额度、浏览器登录、清除授权；手动 Cookie 仅作备用

## 安装

从本机目录安装：

```sh
dsh plugin --profile web add /path/to/local-od-quota
```

或者直接从 GitHub：

```sh
dsh plugin --profile web add git+https://github.com/chnnb123/dsh-od-quota.git
```

装完重启引擎（DSH 桌面版重启 DSH）。

## 配置

1. 在 DSH Go 的额度面板或网页/桌面设置页 **设置 → OpenDesign 额度** 里点 **浏览器登录**
2. 浏览器会打开 OpenDesign 授权页，登录并确认授权
3. 插件会自动获取授权并开始显示额度，不需要复制 Cookie

手动 Cookie 仍可在面板或设置页粘贴，作为备用。

授权信息存在 `$DSH_HOME/od-quota.json`（权限 0600），只用于请求
`amr-api.open-design.ai` 的额度接口。

## 说明

- 额度接口是 OpenDesign 控制台的私有接口，上游变更可能需要适配。
- 授权过期时面板会提示重新登录。
- 桌面版与网页版使用同一套 web 客户端，安装后即可使用。

## 更新说明

见 [CHANGELOG.md](CHANGELOG.md)。

## License

MIT
