const { EmbedBuilder } = require('discord.js');

const { listConditions } = require('./conditions_pb');
const { cutMarkdown } = require('./format');
const siteLinks = require('./site_links');
const { DEBILITY_STATS } = require('./character_schema');

// Freeform notes are intentionally *not* rendered on the main sheet.
// They're reachable via the Notes button (and /notes).
//
// The sheet leads with ASSETS: there is no class/playbook any more. Ability
// text is never mirrored into Discord; asset names link out to the rules site
// so there's one source of truth. The full ability list lives behind the
// Assets button (see lib/asset_views.js).

/** A signed stat value: +2, +0, -1. */
function signedStat(v) {
	const n = Number(v);
	const safe = Number.isFinite(n) ? Math.trunc(n) : 0;
	return safe >= 0 ? `+${safe}` : `${safe}`;
}

/** One asset line: the name links out to its page on the rules site. */
function assetLine(asset) {
	const label = asset && (asset.name || asset.key) ? String(asset.name || asset.key) : 'Unknown';
	const url = asset ? siteLinks.assetUrl(asset.type, asset.key) : null;
	return url ? `• [${label}](${url})` : `• ${label}`;
}

/** Render an asset list as linked lines, or a placeholder when empty. */
function assetLines(list) {
	if (!Array.isArray(list) || !list.length) return '_none yet_';
	return list.map(assetLine).join('\n');
}

async function renderCharacterSheetEmbed(characterRecord) {
	const conditions = await listConditions({ characterId: characterRecord.id });

	const embed = new EmbedBuilder().setTitle(characterRecord.name);

	// Assets lead the sheet.
	embed.addFields({
		name: 'Assets',
		value: cutMarkdown(assetLines(characterRecord.assets), 1024),
		inline: false,
	});

	if (Array.isArray(characterRecord.deed_assets) && characterRecord.deed_assets.length) {
		embed.addFields({
			name: 'Deeds',
			value: cutMarkdown(assetLines(characterRecord.deed_assets), 1024),
			inline: false,
		});
	}

	const stats = characterRecord.stats || {};
	// Group the six stats into the three debility pairs. Each debility gives
	// disadvantage on two stats, so the sheet shows them together and bolds the
	// pair whose debility is currently marked (see RULES/harm-and-healing.md).
	const marked = new Set(
		(Array.isArray(characterRecord.debilities) ? characterRecord.debilities : [])
			.map(d => String(d).toLowerCase()),
	);
	const statLines = Object.entries(DEBILITY_STATS).map(([name, keys]) => {
		const label = marked.has(name.toLowerCase()) ? `**${name}**` : name;
		return `${label} ${keys.map(k => `${k} ${signedStat(stats[k])}`).join(' · ')}`;
	});
	embed.addFields({
		name: 'Stats',
		value: statLines.join('\n'),
		inline: false,
	});

	const hp = characterRecord.hp ?? 0;
	const hpMax = characterRecord.hp_max ?? 0;
	const debils = Array.isArray(characterRecord.debilities) && characterRecord.debilities.length
		? characterRecord.debilities.join(', ')
		: '_none_';
	embed.addFields(
		{ name: 'HP', value: `\`${hp}/${hpMax}\``, inline: true },
		{ name: 'XP', value: `\`${characterRecord.xp ?? 0}\``, inline: true },
		{ name: 'Debilities', value: `\`${debils}\``, inline: true },
	);

	if (characterRecord.instinct) {
		embed.addFields({ name: 'Instinct', value: String(characterRecord.instinct), inline: false });
	}
	if (characterRecord.bond) {
		embed.addFields({ name: 'Bond', value: String(characterRecord.bond), inline: false });
	}

	const condText = conditions.length
		? conditions.map(c => c.name).slice(0, 10).join(', ')
		: '_none_';
	embed.addFields({ name: 'Conditions', value: `\`${condText}\``, inline: false });

	// Quiet pointer to the rules site. (Footers can't be links in Discord, so
	// the Rules ↗ button on the action row carries the actual URL.)
	embed.setFooter({ text: 'Rules: rhune.xyz' });
	embed.setTimestamp(new Date());
	return embed;
}

module.exports = {
	renderCharacterSheetEmbed,
};
