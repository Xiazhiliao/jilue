# 极略（jilue）

极略（`jilue`）是《[无名杀](https://github.com/libnoname/noname)》（Noname）的扩展包，收录「极略三国」系列的魔改与重制武将、技能和卡牌，包含 SK、SR、魂烈、三英、皮肤等武将包以及「七杀包」卡牌包。

- 扩展名称：`极略`
- 当前版本：见 [`info.json`](./info.json) 的 `version` 字段（当前为 `3.0.0000`）
- 仓库地址：<https://github.com/Xiazhiliao/jilue>
- 问题反馈：<https://github.com/Xiazhiliao/jilue/issues>
- 开源协议：[LGPL-2.1](./LICENSE)

> 扩展体积较大（约 200 MB，含 1374 个音频文件、320 个图片文件），首次导入或加载需要一些时间。
> 扩展默认附带七杀卡包与三英（SK三英）武将，不需要时请在游戏内关闭对应的卡牌包/武将包。

## 包含内容

### 武将包

| 包 ID        | 游戏内名称 | 数量 | 说明                                                     |
| ------------ | ---------- | ---- | -------------------------------------------------------- |
| `jlsg_sk`    | SK武将     | 154  | 天罡、地煞、人杰、破军、阴阳、贪狼、将星、SP 等子分类    |
| `jlsg_sr`    | SR武将     | 27   | 含突破与历代版本（可通过「技能替换」切换）               |
| `jlsg_soul`  | 魂烈包     | 54   | 神势力及 SP 神武将                                       |
| `jlsg_sy`    | SK三英     | 42   | 含挑战模式 Boss 与暴怒形态（成对出现）                   |
| `jlsg_skpf`  | 极略皮肤   | 12   | SPF 系列武将                                             |

### 卡牌包

| 包 ID      | 游戏内名称 | 说明                               |
| ---------- | ---------- | ---------------------------------- |
| `jlsg_qs`  | 七杀包     | 极略专属卡牌、宝物牌与相关结算规则 |

### 特殊机制与功能

- **临时牌**：由技能生成的卡牌，置入弃牌堆后销毁，牌面带有橙色高亮样式（`extension.css` 中的 `.jlsg_tempCard-glow`）。
- **许愿**：SP神孙尚香的专属机制，从「征伐 / 宁息 / 混沌」三种命运中选择分支并获得其中一种效果。
- **极略主公buff**：开启后，极略武将作为主公时可从三个随机极略主公技中选择并获得一个（双将模式额外选择一个）。
- **负面效果改写**：部分武将可通过 `lib.jlsg.debuffSkill` 将受到的负面效果改写/转发为其他负面效果。
- **技能替换**：扩展设置中可为部分 SR / SK / 魂烈 / 三英武将切换历史版本的技能组。
- **扩展帮助与更新**：扩展详情页提供「帮助内容」查看机制说明，以及「检查更新Beta」入口。

## 环境要求

- 支持 ES Module 扩展加载的无名杀版本（核心通过动态 `import("extension/极略/extension.js")` 加载扩展）。
- 支持 `const` / `let` / 箭头函数、`import()` 等现代语法的浏览器、Electron 客户端或移动端 WebView；语法或设备过旧时扩展会提示不兼容并终止导入。
- 游戏内导入扩展需要客户端具备文件系统读写权限；若不支持，可使用手动安装方式。

## 安装步骤

### 方式一：游戏内导入扩展包（推荐）

1. 准备 `极略.zip` 扩展压缩包（可从本仓库发布页下载，或自行打包）。
   - 压缩包根目录需要**直接**包含 `info.json`、`extension.js` 等文件，不要在外层再套一层 `极略/` 文件夹，否则游戏无法识别为扩展。
2. 启动无名杀，进入主菜单的「扩展」页，点击「导入扩展」，选择 zip 文件并点击「确定」。
3. 等待导入完成，游戏会自动重启；导入后的扩展默认处于启用状态。若未启用，在「扩展」页点击「极略」开启并重启游戏。
4. 扩展目录名必须为 `极略`（`info.json` 中的 `name` 字段也是 `极略`）。使用第三方导入工具（如“万能导入”“玄武版”）时，请将扩展名设置为 `极略`，否则会提示命名错误或无法加载。
5. 若导入时提示“没有文件系统操作权限，无法导入扩展”，请改用方式二手动安装，或在支持文件读写的客户端中导入。

### 方式二：手动放入扩展目录

1. 将本仓库文件夹命名为 `极略`，放入无名杀 `noname.js` 同级的 `extension/` 目录下，确保存在 `extension/极略/extension.js` 与 `extension/极略/info.json`。
   本机源码布局中的对应路径为 `...\resources\noname\apps\core\extension\极略`。
2. 在「选项 → 通用」中开启「自动导入扩展」（默认关闭），重启游戏后进入「扩展」页启用「极略」；也可按方式一打包成 zip 导入。
3. 手动修改源码或资源后，重启游戏（或刷新页面）即可重新加载。

## 使用示例

### 游戏内使用

1. 启用扩展后，在「武将」页勾选需要使用的武将包（`SK武将`、`SR武将`、`魂烈包`、`SK三英`、`极略皮肤`），在「卡牌」页勾选「七杀包」，即可在对局中选用对应的武将和卡牌。
2. 在「扩展」→「极略」页面按需调整扩展配置：

| 配置项                               | 默认 | 说明                                                                 |
| ------------------------------------ | ---- | -------------------------------------------------------------------- |
| 极略将池（`characterList`）          | 关   | 将扩展检索武将的范围限制在标风 + 极略范围内                          |
| srlose                               | 开   | 是否要求 SR 武将弃置技能                                             |
| 七杀宝物特殊规则（`qsRelic`）        | 关   | 同时装备七杀宝物、进攻马与防御马时，选择弃置其中一张                 |
| 老版本七杀包卡牌（`old_jlsg_qs`）    | 关   | 将部分七杀包卡牌效果回退到官方 6.7.8 版本以前                        |
| 魔势力重构（`syRefactor`）           | 关   | 非挑战模式下将三英武将变更为魔势力、还原名字并设为 AI 禁选           |
| 身份模式背景＆音乐                   | 关   | 替换非挑战模式下的背景图与背景音乐                                   |
| 挑战模式背景＆音乐                   | 关   | 替换挑战模式（Boss 模式）下的背景图与背景音乐                        |
| 极略主公buff（`jlsg_zhuBuff`）       | 关   | 极略武将做主公时随机获得一个极略主公技                               |
| 失效技能时机（`jlsg_disableSkill`）  | 关   | 使 SP神赵云、神周泰、魔孟获的负面效果中包含“失效技能”（未测联机/AI） |
| 技能替换（`oldCharacterReplace`）    | -    | 折叠/展开各武将的历史版本选项（如 最新 / 一代 / 二代 / 三代）        |
| debug                                | 关   | 禁用其他武将包、仅保留极略武将包，测试用                             |

3. 在扩展详情页的「帮助」中点击「帮助内容」，可查看极略主公 buff 一览、许愿、临时牌等机制说明；点击扩展 logo 可显示仓库链接。
4. 开启「debug」后进入游戏，将暂存当前武将包配置并仅启用极略武将包，便于单独测试扩展内容。

### 开发者示例

扩展加载后会在 `lib.jlsg`（同时挂载到 `window.jlsg`）暴露公共 API，技能与卡牌代码中可直接调用（不推荐）。

**创建临时牌**（置入弃牌堆后自动销毁，并带高亮样式）：

```js
async content(event, trigger, player) {
	const card = lib.jlsg.createTempCard("sha", "heart", "fire", 13);
	if (card) {
		await player.gain({
			cards: [card],
			source: player,
			animate: "draw",
			gaintag: ["jlsg_demo"],
		});
	}
}
```

`createTempCard(name, suit, nature, number, isInPile)` 参数说明：

- `name`：牌名；传 `null` 时按当前牌堆构成随机生成一张牌。
- `suit` / `nature` / `number`：花色、属性（仅【杀】等需要属性的牌）与点数，省略时随机。
- `isInPile`：为 `true` 时从当前牌堆中取同名同花色的牌的信息（会覆盖其他参数）。

**判断能否使用牌**：

```js
// 无距离限制且检查使用次数限制时，判断 player 能否对 target 使用【杀】
if (lib.jlsg.canUse(player, { name: "sha" }, target, false, true)) {
	// ...
}
```

`canUse(player, card, target, distance, includecard)` 中 `distance` 传 `false` 表示无距离限制，`includecard` 可传 `true` 或事件对象以检查使用次数限制。

**读取与修改扩展配置**：

```js
const qsRelic = game.getExtensionConfig("极略", "qsRelic");
game.saveExtensionConfig("极略", "qsRelic", true);
```

**获取当前将池**：

```js
// 受「极略将池」等配置与当前启用武将包影响
const list = lib.jlsg.characterList;
```

**新增扩展配置项**：在 `main/config.js` 的 `block` 中添加如下配置，扩展页面会自动生成对应开关：

```js
demoFlag: {
	name: "示例开关",
	intro: "示例配置说明",
	init: false,
},
```

**新增武将/技能示例**：以在 SK 包中添加 `jlsgsk_demo`（技能 `jlsg_demo`）为例，需要分别在以下文件中登记：

```js
// character/jlsg_sk/character.js
jlsgsk_demo: ["male", "wei", 4, ["jlsg_demo"], ["name:张|三"]],

// character/jlsg_sk/translate.js
jlsgsk_demo: "SK张三",
jlsg_demo: "示例",
jlsg_demo_info: "出牌阶段限一次，你可以摸两张牌。",

// character/jlsg_sk/skill.js
jlsg_demo: {
	audio: "ext:极略/audio/skill:2",
	enable: "phaseUse",
	usable: 1,
	async content(event, trigger, player) {
		await player.draw(2);
	},
},
```

## 项目结构

```text
极略/
├── extension.js          # 扩展入口：读取 info.json，组装 precontent / content / config / help / package
├── info.json             # 扩展元数据（名称、简介、作者、版本、仓库地址）
├── extension.css         # 扩展样式（临时牌高亮等）
├── main/
│   ├── basic.js          # 扩展目录路径与 resolve 工具
│   ├── precontent.js     # 预加载：挂载 lib.jlsg、机制补丁、导入武将包与卡牌包
│   ├── prepare.js        # 准备阶段钩子（当前为空）
│   ├── content.js        # 主内容：兼容性检查、将池替换、背景音乐、评级等
│   ├── arenaReady.js     # 对局就绪钩子（当前为空）
│   ├── config.js         # 扩展配置项与「技能替换」设置
│   ├── help.js           # 扩展帮助入口
│   └── main.js           # 默认包定义（character / skill / card）
├── character/
│   ├── index.js          # 汇总各武将包，处理技能替换、前缀、立绘、语音与主公 buff
│   ├── jlsg_sk/          # SK 武将包
│   ├── jlsg_sr/          # SR 武将包
│   ├── jlsg_soul/        # 魂烈包
│   ├── jlsg_sy/          # SK 三英包
│   ├── jlsg_skpf/        # 极略皮肤（SPF）包
│   ├── jlsg_zhu.js       # 极略主公技能
│   └── oldCharacter/     # 历代旧版技能组（技能替换数据）
├── card/
│   ├── index.js          # 卡牌包汇总与七杀包规则处理
│   ├── jlsg_qs.js        # 七杀包（jlsg_qs）
│   └── old_jlsg_qs.js    # 旧版七杀包卡牌覆盖
├── audio/                # 语音与音效（skill / die / card / other）
├── image/                # 武将立绘、卡牌图、背景与 logo
├── modules/              # 本地依赖（idb-keyval）
├── depack.py             # 资源解包辅助脚本（依赖本地 etcpack，仅开发使用）
├── LICENSE               # LGPL-2.1
└── README.md
```

每个武将包目录结构一致：`character.js`（武将定义）、`skill.js`（技能）、`translate.js`（名称与技能描述）、`voices.js`（台词）、`dynamicTranslate.js`（动态描述）、`intro.js`（人物简介）、`card.js`、`characterTitle.js`、`characterFilter.js`、`pinyin.js`、`sort.js` 以及汇总导出的 `index.js`。

## 贡献指南

欢迎提交 Issue 与 Pull Request。较大的改动（尤其是会影响交互体验或既有玩法设定的改动）请先提交 Issue 讨论，避免引入不必要的复杂度；也请尽量通过 Issue 说明问题背景，方便维护者与玩家确认需求。

### 基本流程

1. Fork 本仓库，并从最新的 `PR-Branch` 分支创建你的工作分支（当前主要开发分支为 `PR-Branch`）。
2. 每个分支与 Pull Request 只处理一个明确主题：`feat`（新增武将、技能或功能）与 `fix`（修复 Bug）不要混在同一个 PR 中；不要顺手修改与目标无关的代码、注释或格式。
3. 完成修改后，将扩展放入无名杀实际运行验证，至少覆盖改动涉及的武将、技能与卡牌结算，并留意控制台报错以及 AI / 联机表现。
4. 向 `PR-Branch` 分支提交 Pull Request，说明变更内容、验证方式和关联 Issue。

### 代码规范

- 使用 Tab 字符缩进，CRLF 换行，语句保留分号，遵循仓库现有代码风格。
- 扩展源码以 ES Module 加载。从无名杀核心导入对象时，按所在目录层级调整 `../` 数量（`main/`、`card/` 为 3 层，`character/<pack>/` 为 4 层）：

```js
import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
```

- 新增或重写技能 `content` 时，必须使用 `Async Content`，显式声明 `event`、`trigger`、`player` 参数：

```js
async content(event, trigger, player) {
	await player.draw(2);
}
```

- 不要新增 `Step Content`；`Async Content` 中不要使用 `event.goto()` 或 `event.redo()` 改写控制流，循环使用原生 `while` / `for` 异步循环。
- 调用支持对象参数的 `Player` 事件方法时，优先使用具名对象参数：

```js
await player.gain({
	cards,
	source,
	animate: "giveAuto",
});
```

- 新增公共方法时使用 JSDoc 说明参数、返回值与用途；注释聚焦于设计考量与时序敏感逻辑，不要复述代码字面内容。
- 提交信息建议遵循 Conventional Commits，例如 `feat(character): 新增SK丁原`、`fix(skill): 修复……`、`docs: 补充说明`、`chore(release): 3.0.0000`。
- 若扩展位于无名杀源码树中，可在无名杀仓库根目录对修改路径执行规范检查：

```bash
pnpm eslint apps/core/extension/极略/**
pnpm prettier -c apps/core/extension/极略/**
```

### 武将、技能与资源约定

- 武将 ID 前缀：`jlsgsk_`（SK 包与极略皮肤包）、`jlsgsr_`（SR 包）、`jlsgsoul_`（魂烈包）、`jlsgsy_`（SK三英包）。
- 在对应武将包的 `character.js` 中登记武将定义，在 `translate.js` 中登记武将名、技能名及 `_info` 描述，在 `skill.js` 中定义技能，在 `voices.js` 中登记台词，在 `intro.js` 中登记人物简介。
- 技能 ID 一般使用 `jlsg_` 前缀（三英技能使用 `jlsgsy_` 前缀），不要与无名杀核心或其他扩展的技能重名。
- 语音与图片路径约定：
  - 武将立绘：`image/character/<武将id>.jpg`（由 `character/index.js` 自动补充图片与阵亡语音路径）
  - 阵亡语音：`audio/die/<武将id>.mp3`
  - 技能语音：`audio/skill/<技能id><序号>.mp3`（如 `jlsg_beizhu1.mp3`）
  - 卡牌图片：`image/card/<卡牌id>.png`
  - 卡牌音效：`audio/card/`（卡牌定义中设置 `audio: true` 时会自动指向该目录）
- 新增卡牌在 `card/jlsg_qs.js` 的 `card` 中定义，并同步在 `skill`（卡牌技能）、`translate`（名称与描述）和 `list`（牌堆构成）中登记；设置 `fullskin: true` 时图片路径会自动指向 `image/card/<卡牌id>.png`。
- `character/oldCharacter/` 用于保存历史版本技能组（「技能替换」数据），非必要不要修改既有历史数据。
- 修改技能时请同时检查 AI 行为与联机兼容性（如 `_status.connectMode`、`lib.configOL` 相关分支）。

### 提交前检查

- [ ] 分支基于最新的 `PR-Branch`，变更中没有无关内容。
- [ ] Pull Request 标题符合 Conventional Commits，且 `feat` 与 `fix` 未混在同一个 PR 中。
- [ ] 新增或重写的技能 `content` 使用了 `Async Content`，`Player` 事件调用遵循对象参数规范。
- [ ] 已在游戏中实际加载扩展，验证改动涉及的武将/技能/卡牌结算，并确认控制台无新增报错。
- [ ] 新增资源文件已按约定命名并放在对应目录。

## 许可证

本项目基于 [LGPL-2.1](./LICENSE) 协议开源，提交贡献即表示同意以相同协议发布。
