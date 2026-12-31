// game.import(name: "极略"
import { lib, game, ui, get, ai, _status } from "../../noname.js";
import { precontent } from "./main/precontent.js";
import { prepare } from "./main/prepare.js";
import { content } from "./main/content.js";
import { arenaReady } from "./main/arenaReady.js";
import { config } from "./main/config.js";
import { help } from "./main/help.js";
import { basic } from "./main/basic.js";
import { extensionDefaultPackage } from "./main/main.js";

_status.jlsg_changelog = [
	{
		type: "text",
		data: ["群：702142668<br>备用群：1058928074", '<a href="https://github.com/Xiazhiliao/jilue">点击前往极略Github仓库</a>'],
	},
	{
		type: "text",
		textAlign: "left",
		data: ["更新武将前缀写法", "优化技能AI", "修复〖乱战〗", "翻修七杀包卡牌", "更新“魔”势力配置"],
	},
];

export let type = "extension";
export default async function () {
	const extensionInfo = await lib.init.promises.json(`${basic.extensionDirectoryPath}info.json`);
	let extension = {
		name: extensionInfo.name,
		editable: false,
		connect: true,
		precontent,
		prepare,
		content,
		arenaReady,
		config: await basic.resolve(config),
		help: await basic.resolve(help),
		package: await basic.resolve(extensionDefaultPackage),
		files: { character: [], card: [], skill: [], audio: [] },
	};
	Object.keys(extensionInfo)
		.filter(key => key != "name")
		.forEach(key => (extension.package[key] = extensionInfo[key]));
	extension.package.changelog = _status.jlsg_changelog;
	return extension;
}
