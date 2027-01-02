const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const {
	createRealm,
	getRealmForGuild,
	updateRealm,
} = require('../lib/realms_pb');

const { renderRealmSheetEmbed } = require('../lib/realm_embed');
const {
	STAT_KEYS,
	STAT_MIN,
	STAT_MAX,
	DEBILITIES,
	LIST_FIELDS,
	clampStat,
} = require('../lib/realm_schema');
const { isGuildOwner } = require('../lib/gm');
const { replyEphemeral, deferCommand } = require('../lib/interaction_helpers');
const siteLinks = require('../lib/site_links');

// The realm's list-y sections, with a human label for each.
const LIST_LABELS = {
	resources: 'Resources',
	fortifications: 'Fortifications',
	holdings: 'Holdings',
	improvements: 'Improvements',
	residents: 'Residents',
};

// Display names for the three debilities (stored lowercase).
function titleCase(s) {
	return String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1).toLowerCase();
}

/** The realm sheet's action row: just the Rules ↗ link (the realm is GM-tracked). */
function buildRealmButtons() {
	const row = new ActionRowBuilder();
	row.addComponents(
		new ButtonBuilder()
			.setLabel('Rules ↗')
			.setStyle(ButtonStyle.Link)
			.setURL(siteLinks.REALM_SHEET_URL),
	);
	return row;
}

module.exports = {
	data: new SlashCommandBuilder()
		.setName('realm')
		.setDescription('The realm sheet: the network of holdings you protect')
		.addSubcommand(sub => sub
			.setName('create')
			.setDescription('Create the realm for this server (GM only)')
			.addStringOption(opt => opt.setName('name').setDescription('The realm\'s name').setRequired(true)))
		.addSubcommand(sub => sub
			.setName('sheet')
			.setDescription('Show the realm sheet'))
		.addSubcommand(sub => sub
			.setName('delete')
			.setDescription('Delete the realm for this server (GM only)'))
		.addSubcommand(sub => sub
			.setName('set')
			.setDescription('Set absolute realm values (GM only)')
			.addIntegerOption(opt => opt.setName('fortunes').setDescription(`Fortunes (${STAT_MIN}..${STAT_MAX})`).setRequired(false).setMinValue(STAT_MIN).setMaxValue(STAT_MAX))
			.addIntegerOption(opt => opt.setName('population').setDescription(`Population (${STAT_MIN}..${STAT_MAX})`).setRequired(false).setMinValue(STAT_MIN).setMaxValue(STAT_MAX))
			.addIntegerOption(opt => opt.setName('prosperity').setDescription(`Prosperity (${STAT_MIN}..${STAT_MAX})`).setRequired(false).setMinValue(STAT_MIN).setMaxValue(STAT_MAX))
			.addIntegerOption(opt => opt.setName('defenses').setDescription(`Defenses (${STAT_MIN}..${STAT_MAX})`).setRequired(false).setMinValue(STAT_MIN).setMaxValue(STAT_MAX))
			.addIntegerOption(opt => opt.setName('surplus').setDescription('Surplus (0+)').setRequired(false).setMinValue(0)))
		.addSubcommand(sub => sub
			.setName('mod')
			.setDescription('Modify realm values by deltas (GM only)')
			.addIntegerOption(opt => opt.setName('fortunes').setDescription('Fortunes delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('population').setDescription('Population delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('prosperity').setDescription('Prosperity delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('defenses').setDescription('Defenses delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('surplus').setDescription('Surplus delta (+/-)').setRequired(false)))
		.addSubcommandGroup(group => group
			.setName('debility')
			.setDescription('Mark or clear a realm debility')
			.addSubcommand(sub => sub
				.setName('add')
				.setDescription('Mark a realm debility (GM only)')
				.addStringOption(opt => opt.setName('name').setDescription('Debility').setRequired(true)
					.addChoices(...DEBILITIES.map(d => ({ name: titleCase(d), value: d })))))
			.addSubcommand(sub => sub
				.setName('remove')
				.setDescription('Clear a realm debility (GM only)')
				.addStringOption(opt => opt.setName('name').setDescription('Debility').setRequired(true)
					.addChoices(...DEBILITIES.map(d => ({ name: titleCase(d), value: d }))))))
		.addSubcommandGroup(group => group
			.setName('list')
			.setDescription('Add or remove a realm list entry')
			.addSubcommand(sub => sub
				.setName('add')
				.setDescription('Add an entry to a realm list (GM only)')
				.addStringOption(opt => opt.setName('field').setDescription('Which list').setRequired(true)
					.addChoices(...LIST_FIELDS.map(f => ({ name: LIST_LABELS[f], value: f }))))
				.addStringOption(opt => opt.setName('text').setDescription('The entry').setRequired(true)))
			.addSubcommand(sub => sub
				.setName('remove')
				.setDescription('Remove an entry from a realm list (GM only)')
				.addStringOption(opt => opt.setName('field').setDescription('Which list').setRequired(true)
					.addChoices(...LIST_FIELDS.map(f => ({ name: LIST_LABELS[f], value: f }))))
				.addStringOption(opt => opt.setName('text').setDescription('The entry to remove').setRequired(true)))),

	async execute(interaction) {
		const group = interaction.options.getSubcommandGroup(false);
		const sub = interaction.options.getSubcommand();

		try {
			if (!interaction.guildId) {
				await replyEphemeral(interaction, { content: 'This command only works inside a server.', ephemeral: true });
				return;
			}

			// Ack within Discord's 3s window before any PocketBase work.
			await deferCommand(interaction);

			// Guild owner = GM. The realm is GM-tracked; mutations are GM-only.
			const isGm = await isGuildOwner(interaction, interaction.user.id);

			/** Resolve the realm, replying with a friendly message when there is none. */
			async function loadRealm() {
				const realm = await getRealmForGuild({ guildId: interaction.guildId });
				if (!realm) {
					await replyEphemeral(interaction, { content: 'No realm yet for this server. The GM can create one with `/realm create name:<name>`.', ephemeral: true });
					return null;
				}
				return realm;
			}

			if (sub === 'create') {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can create the realm.', ephemeral: true });
					return;
				}
				const existing = await getRealmForGuild({ guildId: interaction.guildId });
				if (existing) {
					await replyEphemeral(interaction, { content: `This server already has a realm: **${existing.name}**. Use \`/realm sheet\` to view it.`, ephemeral: true });
					return;
				}
				const name = interaction.options.getString('name');
				const record = await createRealm({ guildId: interaction.guildId, name });
				const embed = await renderRealmSheetEmbed(record);
				await replyEphemeral(interaction, { embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			if (sub === 'sheet') {
				const realm = await loadRealm();
				if (!realm) return;
				const embed = await renderRealmSheetEmbed(realm);
				await replyEphemeral(interaction, { embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			if (sub === 'delete') {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can delete the realm.', ephemeral: true });
					return;
				}
				const realm = await loadRealm();
				if (!realm) return;
				// Two-step confirm — deleting the realm is irreversible.
				const confirmRow = new ActionRowBuilder().addComponents(
					new ButtonBuilder()
						.setCustomId(`rhune:realmdel:${realm.id}`)
						.setLabel(`Delete ${realm.name}`.slice(0, 80))
						.setStyle(ButtonStyle.Danger),
					new ButtonBuilder()
						.setCustomId(`rhune:realmcancel:${realm.id}`)
						.setLabel('Cancel')
						.setStyle(ButtonStyle.Secondary),
				);
				await replyEphemeral(interaction, {
					content: `⚠️ Delete the realm **${realm.name}**? This is permanent: its stats, holdings, and notes go with it.`,
					components: [confirmRow],
					ephemeral: true,
				});
				return;
			}

			if (sub === 'set') {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can set realm values.', ephemeral: true });
					return;
				}
				const realm = await loadRealm();
				if (!realm) return;

				const patch = {};
				const stats = { ...(realm.stats || {}) };
				let statsChanged = false;
				for (const k of STAT_KEYS) {
					const v = interaction.options.getInteger(k.toLowerCase());
					if (v === null) continue;
					stats[k] = clampStat(v);
					statsChanged = true;
				}
				if (statsChanged) patch.stats = stats;

				const surplus = interaction.options.getInteger('surplus');
				if (surplus !== null) patch.surplus = Math.max(0, surplus);

				if (!Object.keys(patch).length) {
					await replyEphemeral(interaction, { content: 'Nothing to update: pass at least one value.', ephemeral: true });
					return;
				}

				const updated = await updateRealm({ id: realm.id, patch });
				const embed = await renderRealmSheetEmbed(updated);
				await replyEphemeral(interaction, { content: 'Updated the realm.', embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			if (sub === 'mod') {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can modify realm values.', ephemeral: true });
					return;
				}
				const realm = await loadRealm();
				if (!realm) return;

				const patch = {};
				const stats = { ...(realm.stats || {}) };
				let statsChanged = false;
				for (const k of STAT_KEYS) {
					const delta = interaction.options.getInteger(k.toLowerCase());
					if (delta === null) continue;
					const current = Number(stats[k] ?? 0);
					stats[k] = clampStat(current + delta);
					statsChanged = true;
				}
				if (statsChanged) patch.stats = stats;

				const surplusDelta = interaction.options.getInteger('surplus');
				if (surplusDelta !== null) {
					patch.surplus = Math.max(0, Number(realm.surplus ?? 0) + surplusDelta);
				}

				if (!Object.keys(patch).length) {
					await replyEphemeral(interaction, { content: 'Nothing to update: pass at least one delta.', ephemeral: true });
					return;
				}

				const updated = await updateRealm({ id: realm.id, patch });
				const embed = await renderRealmSheetEmbed(updated);
				await replyEphemeral(interaction, { content: 'Modified the realm.', embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			if (group === 'debility' && (sub === 'add' || sub === 'remove')) {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can change realm debilities.', ephemeral: true });
					return;
				}
				const realm = await loadRealm();
				if (!realm) return;

				const name = String(interaction.options.getString('name')).toLowerCase();
				let debils = Array.isArray(realm.debilities) ? realm.debilities.filter(Boolean) : [];

				if (sub === 'add') {
					if (debils.includes(name)) {
						await replyEphemeral(interaction, { content: `**${titleCase(name)}** is already marked.`, ephemeral: true });
						return;
					}
					debils.push(name);
				}
				else {
					if (!debils.includes(name)) {
						await replyEphemeral(interaction, { content: `**${titleCase(name)}** is not marked.`, ephemeral: true });
						return;
					}
					debils = debils.filter(d => d !== name);
				}

				const updated = await updateRealm({ id: realm.id, patch: { debilities: debils } });
				const embed = await renderRealmSheetEmbed(updated);
				const verb = sub === 'add' ? 'Marked' : 'Cleared';
				await replyEphemeral(interaction, { content: `${verb} **${titleCase(name)}**.`, embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			if (group === 'list' && (sub === 'add' || sub === 'remove')) {
				if (!isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner (the GM) can change realm lists.', ephemeral: true });
					return;
				}
				const realm = await loadRealm();
				if (!realm) return;

				const field = interaction.options.getString('field');
				const text = String(interaction.options.getString('text')).trim();
				if (!LIST_FIELDS.includes(field)) {
					await replyEphemeral(interaction, { content: 'That is not a realm list.', ephemeral: true });
					return;
				}
				if (!text) {
					await replyEphemeral(interaction, { content: 'Give the entry some text.', ephemeral: true });
					return;
				}

				let list = Array.isArray(realm[field]) ? realm[field].filter(Boolean) : [];

				if (sub === 'add') {
					if (list.includes(text)) {
						await replyEphemeral(interaction, { content: `**${text}** is already in ${LIST_LABELS[field]}.`, ephemeral: true });
						return;
					}
					list = [...list, text];
				}
				else {
					const before = list.length;
					list = list.filter(s => s !== text);
					if (list.length === before) {
						await replyEphemeral(interaction, { content: `No entry **${text}** in ${LIST_LABELS[field]}.`, ephemeral: true });
						return;
					}
				}

				const updated = await updateRealm({ id: realm.id, patch: { [field]: list } });
				const embed = await renderRealmSheetEmbed(updated);
				const verb = sub === 'add' ? 'Added to' : 'Removed from';
				await replyEphemeral(interaction, { content: `${verb} ${LIST_LABELS[field]}: **${text}**`, embeds: [embed], components: [buildRealmButtons()], ephemeral: true });
				return;
			}

			await replyEphemeral(interaction, { content: 'Unknown subcommand.', ephemeral: true });
		}
		catch (err) {
			console.error(err);
			await replyEphemeral(interaction, { content: 'Something went wrong on my end. Try that again. If it keeps happening, let Kaia know.', ephemeral: true });
		}
	},
};
