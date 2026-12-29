import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
import characters from "./character.js";
import cards from "./card.js";
import pinyins from "./pinyin.js";
import skills from "./skill.js";
import translates from "./translate.js";
import characterIntros from "./intro.js";
import characterFilters from "./characterFilter.js";
import dynamicTranslates from "./dynamicTranslate.js";
import characterTitle from "./characterTitle.js";
import voices from "./voices.js";
import { characterSort, characterSortTranslate } from "./sort.js";

export default {
	name: "jlsg_soul",
	connect: true,
	//connectBanned: ["jlsg_sp_diaochan"],
	character: { ...characters },
	characterSort: {
		//jlsg_soul: characterSort,
	},
	characterFilter: { ...characterFilters },
	characterTitle: { ...characterTitle },
	dynamicTranslate: { ...dynamicTranslates },
	characterIntro: { ...characterIntros },
	card: { ...cards },
	skill: { ...skills },
	translate: { ...translates, ...voices, ...characterSortTranslate },
	pinyins: { ...pinyins },
};
