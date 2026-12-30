# local-od-quota

在 **DSH Go 手机端** 和 **DSH 网页端** 显示 OpenDesign 套餐额度的插件。

## 功能

- **DSH Go 原生**
  - 输入框附近 `OD 额度` dock：5 小时 / 7 天两条绿色进度条
  - 对话页「插件」里的 `OD 额度` 面板：进度条、小数百分比、重置倒计时、钱包余额
  - 输入框下方一个很小的 `OD` 胶囊，点开即额度面板
  - 面板里可以直接粘贴会话 Cookie 并保存
- **DSH 网页端**
  - 输入框右侧双绿条额度药丸（5h / 7d），点开看明细
  - 设置页 `OpenDesign 额度`：查看额度、粘贴 / 清除 Cookie

## 安装

从本机目录安装：

```sh
dsh plugin --profile web add /path/to/local-od-quota
```

或者直接从 GitHub：

```sh
dsh plugin --profile web add git+https://github.com/chnnb123/dsh-od-quota.git
```

装完重启引擎（桌面端重启 DSH）。

## 配置

1. 浏览器登录 `open-design.ai`
2. 打开「方案与余额」页，F12 → Network，刷新，找到 `coding-plan-usage` 请求
3. 复制 Request Headers 里的完整 `cookie` 值（不是 `sk-` Key）
4. 在 DSH Go 的额度面板粘贴保存，或在网页版 **设置 → OpenDesign 额度** 里保存

Cookie 存在 `$DSH_HOME/od-quota.json`（权限 0600），只用于请求
`amr-api.open-design.ai` 的额度接口。

## 说明

- 额度接口是 OpenDesign 控制台的私有接口，上游变更可能需要适配。
- Cookie 会过期，失效时面板会提示重新获取。
- DSH Go 手机环境没有浏览器自动登录，需要手动粘贴 Cookie。
- 输入框 maxLength 为 900，过长的 Cookie 可在网页设置页粘贴。

## License

MIT
