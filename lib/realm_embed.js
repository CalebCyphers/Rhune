const { EmbedBuilder } = require('discord.js');

const { cutMarkdown } = require('./format');
const { STAT_KEYS, STAT_MOVES } = require('./realm_schema');

// The realm sheet leads with the four stats and Surplus — the numbers the
// homefront moves actually roll. The list-y sections (resources, fortifications,
// holdings, improvements, residents) are fiction, shown compactly and cut for
// space. Rules text is never mirrored into Discord; the Rules link points at
// the site so there's one source of truth.

/** A signed stat value: +2, +0, -1. */
function signedStat(v) {
	const n = Number(v);
	const safe = Number.isFinite(n) ? Math.trunc(n) : 0;
	return safe >= 0 ? `+${safe}` : `${safe}`;
}

/** A compact bulleted list, or a placeholder when empty. */
function bulletList(list, { limit = 8 } = {}) {
	if (!Array.isArray(list) || !list.length) return '_none yet_';
	const shown = list.slice(0, limit).map(s => `• ${String(s)}`);
	if (list.length > limit) shown.push(`• …and ${list.length - limit} more`);
	return shown.join('\n');
}

async function renderRealmSheetEmbed(realmRecord) {
	const embed = new EmbedBuilder().setTitle(`🏰 ${realmRecord.name || 'The Realm'}`);

	const stats = realmRecord.stats || {};
	const statLines = STAT_KEYS.map(k => `${k} ${signedStat(stats[k])} · _${STAT_MOVES[k]}_`);
	embed.addFields({
		name: 'Stats',
		value: cutMarkdown(statLines.join('\n'), 1024),
		inline: false,
	});

	embed.addFields({
		name: 'Surplus',
		value: `\`${realmRecord.surplus ?? 0}\``,
		inline: true,
	});

	const debils = Array.isArray(realmRecord.debilities) && realmRecord.debilities.length
		? realmRecord.debilities.join(', ')
		: '_none_';
	embed.addFields({ name: 'Debilities', value: `\`${debils}\``, inline: true });

	embed.addFields({
		name: 'Holdings',
		value: cutMarkdown(bulletList(realmRecord.holdings), 1024),
		inline: false,
	});

	if (Array.isArray(realmRecord.resources) && realmRecord.resources.length) {
		embed.addFields({
			name: 'Resources',
			value: cutMarkdown(bulletList(realmRecord.resources), 1024),
			inline: false,
		});
	}

	if (Array.isArray(realmRecord.fortifications) && realmRecord.fortifications.length) {
		embed.addFields({
			name: 'Fortifications',
			value: cutMarkdown(bulletList(realmRecord.fortifications), 1024),
			inline: false,
		});
	}

	if (Array.isArray(realmRecord.improvements) && realmRecord.improvements.length) {
		embed.addFields({
			name: 'Improvements',
			value: cutMarkdown(bulletList(realmRecord.improvements), 1024),
			inline: false,
		});
	}

	if (Array.isArray(realmRecord.residents) && realmRecord.residents.length) {
		embed.addFields({
			name: 'Residents',
			value: cutMarkdown(bulletList(realmRecord.residents), 1024),
			inline: false,
		});
	}

	// Quiet pointer to the rules site. (Footers can't be links in Discord, so
	// the Rules ↗ button on the action row carries the actual URL.)
	embed.setFooter({ text: 'Rules: rhune.xyz' });
	embed.setTimestamp(new Date());
	return embed;
}

module.exports = {
	renderRealmSheetEmbed,
	signedStat,
	bulletList,
};
