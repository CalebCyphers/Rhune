// Edit-view embed + component builders.
//
// The sheet's Edit button opens a small editing surface for HP, XP, and
// debilities, plus secondary views for Stats, Assets, and Max HP. HP, XP,
// debility, and stat changes are applied as button deltas in index.js; max HP
// changes route through lib/edit_ops.js.

const {
	EmbedBuilder,
	ActionRowBuilder,
	ButtonBuilder,
	ButtonStyle,
} = require('discord.js');

const { DEBILITY_STATS } = require('./character_schema');
const siteLinks = require('./site_links');
const { getAsset } = require('./asset_catalog');

const ALL_DEBILITIES = ['Weakened', 'Dazed', 'Miserable'];

/** A signed stat value: +2, +0, -1. */
function signedStat(v) {
	const n = Number(v);
	const safe = Number.isFinite(n) ? Math.trunc(n) : 0;
	return safe >= 0 ? `+${safe}` : `${safe}`;
}

/** The record's marked debilities, lowercased, as a Set. */
function markedDebilities(record) {
	return new Set(
		(Array.isArray(record.debilities) ? record.debilities : [])
			.map(d => String(d).toLowerCase()),
	);
}

/** The three debility-paired stat lines, bolding the pair whose debility is marked. */
function statLines(record) {
	const stats = record.stats || {};
	const marked = markedDebilities(record);
	return Object.entries(DEBILITY_STATS).map(([name, keys]) => {
		const label = marked.has(name.toLowerCase()) ? `**${name}**` : name;
		return `${label} ${keys.map(k => `${k} ${signedStat(stats[k])}`).join(' · ')}`;
	});
}

/** One asset line: the name links out to its page on the rules site. */
function assetLine(asset) {
	const label = asset && (asset.name || asset.key) ? String(asset.name || asset.key) : 'Unknown';
	const type = asset && asset.type;
	const key = asset && asset.key;
	const cat = key ? getAsset(type, key) : null;
	const name = (cat && cat.name) || label;
	const url = siteLinks.assetUrl(type, key);
	return url ? `• [${name}](${url})` : `• ${name}`;
}

// ---------------------------------------------------------------------------
// Main edit view
// ---------------------------------------------------------------------------

function buildEditView(record) {
	const debils = markedDebilities(record);
	const debilDesc = ALL_DEBILITIES.map(d => `${debils.has(d.toLowerCase()) ? '☑' : '☐'} ${d}`).join('\n');

	const editEmbed = new EmbedBuilder()
		.setTitle(`Editing: ${record.name}`)
		.setDescription([
			`**HP:** \`${record.hp ?? '?'}/${record.hp_max ?? '?'}\``,
			`**XP:** \`${record.xp ?? 0}\``,
			`**Debilities:**\n${debilDesc}`,
		].join('\n'))
		.setTimestamp(new Date());

	const hpRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:edithp:${record.id}:-`)
				.setLabel('HP −1')
				.setStyle(ButtonStyle.Danger),
			new ButtonBuilder()
				.setCustomId(`rhune:edithp:${record.id}:+`)
				.setLabel('HP +1')
				.setStyle(ButtonStyle.Success),
		);

	const xpRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editxp:${record.id}:-`)
				.setLabel('XP −1')
				.setStyle(ButtonStyle.Secondary),
			new ButtonBuilder()
				.setCustomId(`rhune:editxp:${record.id}:+`)
				.setLabel('XP +1')
				.setStyle(ButtonStyle.Secondary),
		);

	const debilRow = new ActionRowBuilder();
	for (const d of ALL_DEBILITIES) {
		const isActive = debils.has(d.toLowerCase());
		debilRow.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editdebil:${record.id}:${d}`)
				.setLabel(`${isActive ? '☑' : '☐'} ${d}`)
				.setStyle(isActive ? ButtonStyle.Danger : ButtonStyle.Secondary),
		);
	}

	const navRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editstats:${record.id}`)
				.setLabel('Stats')
				.setStyle(ButtonStyle.Primary),
			new ButtonBuilder()
				.setCustomId(`rhune:editassets:${record.id}`)
				.setLabel('Assets')
				.setStyle(ButtonStyle.Primary),
			new ButtonBuilder()
				.setCustomId(`rhune:editmaxhpview:${record.id}`)
				.setLabel('Max HP')
				.setStyle(ButtonStyle.Secondary),
			new ButtonBuilder()
				.setCustomId(`rhune:editdone:${record.id}`)
				.setLabel('Done')
				.setStyle(ButtonStyle.Primary),
		);

	return {
		editEmbed,
		editComponents: [hpRow, xpRow, debilRow, navRow],
	};
}

// ---------------------------------------------------------------------------
// Stats view
// ---------------------------------------------------------------------------

function buildStatsEditView(record) {
	const stats = record.stats || {};

	const embed = new EmbedBuilder()
		.setTitle(`Stats: ${record.name}`)
		.setDescription(statLines(record).join('\n'))
		.setFooter({ text: 'Stats are freely adjustable.' })
		.setTimestamp(new Date());

	const rows = [];
	for (const keys of Object.values(DEBILITY_STATS)) {
		const row = new ActionRowBuilder();
		for (const k of keys) {
			const v = signedStat(stats[k]);
			row.addComponents(
				new ButtonBuilder()
					.setCustomId(`rhune:editstat:${record.id}:${k}:-`)
					.setLabel(`${k} ${v} −`)
					.setStyle(ButtonStyle.Danger),
				new ButtonBuilder()
					.setCustomId(`rhune:editstat:${record.id}:${k}:+`)
					.setLabel(`${k} ${v} +`)
					.setStyle(ButtonStyle.Success),
			);
		}
		rows.push(row);
	}

	rows.push(new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:editback:${record.id}`)
			.setLabel('Back')
			.setStyle(ButtonStyle.Primary),
	));

	return { embeds: [embed], components: rows };
}

// ---------------------------------------------------------------------------
// Max HP view
// ---------------------------------------------------------------------------

function buildMaxHpEditView(record) {
	const embed = new EmbedBuilder()
		.setTitle(`Max HP: ${record.name}`)
		.setDescription(`**Max HP:** \`${record.hp_max ?? '?'}\``)
		.setTimestamp(new Date());

	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:editmaxhp:${record.id}:-`)
			.setLabel('Max HP −1')
			.setStyle(ButtonStyle.Danger),
		new ButtonBuilder()
			.setCustomId(`rhune:editmaxhp:${record.id}:+`)
			.setLabel('Max HP +1')
			.setStyle(ButtonStyle.Success),
		new ButtonBuilder()
			.setCustomId(`rhune:editback:${record.id}`)
			.setLabel('Back')
			.setStyle(ButtonStyle.Primary),
	);

	return { embeds: [embed], components: [row] };
}

// ---------------------------------------------------------------------------
// Assets view (inside Edit: add/remove live here so they stay deliberate)
// ---------------------------------------------------------------------------

function buildEditAssetsView(record) {
	const assets = Array.isArray(record.assets) ? record.assets : [];
	const deeds = Array.isArray(record.deed_assets) ? record.deed_assets : [];
	const combined = [...assets, ...deeds];

	const embed = new EmbedBuilder()
		.setTitle(`Assets: ${record.name}`)
		.setFooter({ text: 'Rules: rhune.xyz' })
		.setTimestamp(new Date());

	if (!combined.length) {
		embed.setDescription('_No assets yet._');
	}
	else {
		embed.setDescription(combined.map(assetLine).join('\n'));
	}

	const row = new ActionRowBuilder().addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:assetadd:${record.id}`)
			.setLabel('Add asset')
			.setStyle(ButtonStyle.Primary),
		new ButtonBuilder()
			.setCustomId(`rhune:editassetrm:${record.id}`)
			.setLabel('Remove asset')
			.setStyle(ButtonStyle.Danger),
		new ButtonBuilder()
			.setCustomId(`rhune:editback:${record.id}`)
			.setLabel('Back')
			.setStyle(ButtonStyle.Primary),
	);

	return { embeds: [embed], components: [row] };
}

module.exports = {
	buildEditView,
	buildStatsEditView,
	buildMaxHpEditView,
	buildEditAssetsView,
};
