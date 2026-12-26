const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const {
	listCharacters,
	getCharacterById,
	createCharacter,
	setActiveCharacter,
	getActiveCharacterId,
	updateCharacter,
	renameCharacter,
} = require('../lib/characters_pb');

const { renderCharacterSheetEmbed } = require('../lib/character_embed');
const { DEFAULT_STATS, HP_MAX_DEFAULT, XP_DEFAULT } = require('../lib/character_schema');
const { buildSheetButtons } = require('../lib/sheet_buttons');
const { addCondition, removeCondition } = require('../lib/conditions_pb');
const { resolveCharacterTarget } = require('../lib/resolve_target');
const { disambiguationMessage } = require('../lib/disambiguation');
const { setPending } = require('../lib/pending_actions');
const { isGuildOwner } = require('../lib/gm');
const { replyEphemeral, deferCommand } = require('../lib/interaction_helpers');

module.exports = {
	data: new SlashCommandBuilder()
		.setName('char')
		.setDescription('Character management')
		.addSubcommand(sub => sub
			.setName('create')
			.setDescription('Create a character (and optionally set active)')
			.addStringOption(opt => opt.setName('name').setDescription('Character name').setRequired(true))
			.addBooleanOption(opt => opt.setName('set_active').setDescription('Set as your active character in this server').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('list')
			.setDescription('List your characters in this server')
			.addBooleanOption(opt => opt.setName('all').setDescription('List all characters in the server (admin/debug)').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('rename')
			.setDescription('Rename one of your characters')
			.addStringOption(opt => opt.setName('new_name').setDescription('New character name').setRequired(true))
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('delete')
			.setDescription('Delete one of your characters')
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('active')
			.setDescription('Set your active character by name or id')
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id').setRequired(true)))
		.addSubcommand(sub => sub
			.setName('sheet')
			.setDescription('Show a character sheet (by name/id, or your active character)')
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('set')
			.setDescription('Set absolute character values (owner only)')
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false))
			.addIntegerOption(opt => opt.setName('hp').setDescription('HP').setRequired(false))
			.addIntegerOption(opt => opt.setName('hp_max').setDescription('HP max').setRequired(false))
			.addIntegerOption(opt => opt.setName('xp').setDescription('XP').setRequired(false)))
		.addSubcommand(sub => sub
			.setName('mod')
			.setDescription('Modify character values by deltas (owner only)')
			.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false))
			.addIntegerOption(opt => opt.setName('hp').setDescription('HP delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('hp_max').setDescription('HP max delta (+/-)').setRequired(false))
			.addIntegerOption(opt => opt.setName('xp').setDescription('XP delta (+/-)').setRequired(false)))
		.addSubcommandGroup(group => group
			.setName('condition')
			.setDescription('Manage character conditions')
			.addSubcommand(sub => sub
				.setName('add')
				.setDescription('Add a condition')
				.addStringOption(opt => opt.setName('name').setDescription('Condition name').setRequired(true))
				.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false)))
			.addSubcommand(sub => sub
				.setName('remove')
				.setDescription('Remove a condition')
				.addStringOption(opt => opt.setName('name').setDescription('Condition name').setRequired(true))
				.addStringOption(opt => opt.setName('target').setDescription('Character name or record id (defaults to active)').setRequired(false)))),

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

			// Guild owner = GM. GMs may check & edit any character in the guild.
			const isGm = await isGuildOwner(interaction, interaction.user.id);

			if (sub === 'create') {
				const name = interaction.options.getString('name');
				const setActive = interaction.options.getBoolean('set_active') || false;

				// A blank sheet: default stats, full HP, no XP. The player edits
				// fields on the sheet afterwards; there is no guided creation flow.
				const record = await createCharacter({
					guildId: interaction.guildId,
					ownerUserId: interaction.user.id,
					name,
					stats: { ...DEFAULT_STATS },
					hp: HP_MAX_DEFAULT,
					hpMax: HP_MAX_DEFAULT,
					xp: XP_DEFAULT,
				});

				if (setActive) {
					await setActiveCharacter({ guildId: interaction.guildId, userId: interaction.user.id, characterId: record.id });
				}

				const embed = await renderCharacterSheetEmbed(record);

				// Sheet action buttons (shared builder; includes the Rules ↗ link).
				const components = [buildSheetButtons(record)];

				await replyEphemeral(interaction, { embeds: [embed], components, ephemeral: true });
				return;
			}

			if (sub === 'list') {
				const all = interaction.options.getBoolean('all') || false;

				// Listing all characters in the server is a GM (guild owner) action.
				if (all && !isGm) {
					await replyEphemeral(interaction, { content: 'Only the guild owner can list all characters in this server.', ephemeral: true });
					return;
				}

				const chars = await listCharacters({
					guildId: interaction.guildId,
					ownerUserId: all ? null : interaction.user.id,
				});

				if (!chars.length) {
					await replyEphemeral(interaction, { content: all ? 'No characters found in this server yet.' : 'You have no characters in this server yet.', ephemeral: true });
					return;
				}

				const activeId = await getActiveCharacterId({ guildId: interaction.guildId, userId: interaction.user.id });
				const lines = chars.map(c => {
					const activeMark = c.id === activeId ? ' (active)' : '';
					const playbookText = c.playbook ? ` (${c.playbook})` : '';
					// GM list shows who made each character; players just see their own.
					const ownerText = all && c.owner_user_id ? ` — <@${c.owner_user_id}>` : '';
					return `• **${c.name}**${playbookText} — \`${c.id}\`${ownerText}${activeMark}`;
				});

				await replyEphemeral(interaction, { content: lines.join('\n'), ephemeral: true });
				return;
			}

			if (sub === 'rename') {
				const newName = interaction.options.getString('new_name');
				const record = await resolveCharRecord();
				if (!record) {
					await interaction.editReply({ content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char rename`.' });
					return;
				}
				if (record.kind === 'ambiguous') {
					setPending(interaction.user.id, { action: 'rename', payload: { newName } });
					await interaction.editReply(disambiguationMessage({ target: record.target, matches: record.matches, action: 'rename' }));
					return;
				}
				if (record.kind === 'none') {
					await interaction.editReply({ content: `No character found matching **${record.target}**.` });
					return;
				}
				if (record.kind === 'missing') {
					await interaction.editReply({ content: 'No active character set.' });
					return;
				}
				if (record.guild_id !== interaction.guildId) {
					await interaction.editReply({ content: 'That character is not from this server.' });
					return;
				}
				if (record.owner_user_id !== interaction.user.id) {
					await interaction.editReply({ content: 'You do not own that character.' });
					return;
				}

				await renameCharacter({ id: record.id, newName });
				await interaction.editReply({ content: `Renamed character to **${newName}**.` });
				return;
			}

			if (sub === 'delete') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char delete`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					setPending(interaction.user.id, { action: 'delete' });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'delete' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}
				if (record.guild_id !== interaction.guildId) {
					await replyEphemeral(interaction, { content: 'That character is not from this server.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}

				// Two-step confirm — deletion is irreversible (and cascades to the
				// character's notes + conditions), so never do it on one click.
				const confirmRow = new ActionRowBuilder().addComponents(
					new ButtonBuilder()
						.setCustomId(`rhune:confirmdelete:${record.id}`)
						.setLabel(`Delete ${record.name}`.slice(0, 80))
						.setStyle(ButtonStyle.Danger),
					new ButtonBuilder()
						.setCustomId(`rhune:canceldelete:${record.id}`)
						.setLabel('Cancel')
						.setStyle(ButtonStyle.Secondary),
				);
				await replyEphemeral(interaction, {
					content: `⚠️ Delete **${record.name}**? This is permanent — their notes and conditions go with them.`,
					components: [confirmRow],
					ephemeral: true,
				});
				return;
			}

			if (sub === 'active') {
				const target = interaction.options.getString('target');
				const res = await resolveCharacterTarget({ guildId: interaction.guildId, userId: interaction.user.id, target });
				if (res.kind === 'ambiguous') {
					setPending(interaction.user.id, { action: 'active' });
					await replyEphemeral(interaction, disambiguationMessage({ target: res.target, matches: res.matches, action: 'active' }));
					return;
				}
				if (res.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${res.target}**.`, ephemeral: true });
					return;
				}
				if (res.kind !== 'ok') {
					await replyEphemeral(interaction, { content: 'Could not resolve character target.', ephemeral: true });
					return;
				}
				const record = res.record;
				if (record.guild_id !== interaction.guildId) {
					await replyEphemeral(interaction, { content: 'That character id is not from this server.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}

				await setActiveCharacter({ guildId: interaction.guildId, userId: interaction.user.id, characterId: record.id });
				await replyEphemeral(interaction, { content: 'Set active character to **' + record.name + '** (`' + record.id + '`).', ephemeral: true });
				return;
			}

			async function resolveCharRecord() {
				const target = interaction.options.getString('target');
				if (target) {
					const res = await resolveCharacterTarget({ guildId: interaction.guildId, userId: interaction.user.id, target });
					if (res.kind === 'ok') return res.record;
					// Pass through object for error handling.
					return res;
				}
				const activeId = await getActiveCharacterId({ guildId: interaction.guildId, userId: interaction.user.id });
				if (!activeId) return null;
				return getCharacterById({ id: activeId });
			}

			if (sub === 'sheet') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char sheet`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					setPending(interaction.user.id, { action: 'sheet' });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'sheet' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}

				if (record.guild_id !== interaction.guildId) {
					await replyEphemeral(interaction, { content: 'That character is not from this server.', ephemeral: true });
					return;
				}

				// Sheet: owner, or the guild owner (GM) may view any character in the guild.
				if (record.owner_user_id !== interaction.user.id && !isGm) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}

				const embed = await renderCharacterSheetEmbed(record);

				// Sheet action buttons (shared builder; includes the Rules ↗ link).
				const components = [buildSheetButtons(record)];

				await replyEphemeral(interaction, { embeds: [embed], components, ephemeral: true });
				return;
			}

			if (sub === 'set') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char set`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					const patch = {};
					const hp = interaction.options.getInteger('hp');
					const hpMax = interaction.options.getInteger('hp_max');
					const xp = interaction.options.getInteger('xp');
					if (hp !== null) patch.hp = hp;
					if (hpMax !== null) patch.hp_max = hpMax;
					if (xp !== null) patch.xp = xp;

					setPending(interaction.user.id, { action: 'set', payload: { patch } });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'set' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}
				if (record.guild_id !== interaction.guildId) {
					await replyEphemeral(interaction, { content: 'That character is not from this server.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id && !isGm) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}

				const patch = {};

				const hp = interaction.options.getInteger('hp');
				const hpMax = interaction.options.getInteger('hp_max');
				const xp = interaction.options.getInteger('xp');

				if (hp !== null) patch.hp = hp;
				if (hpMax !== null) patch.hp_max = hpMax;
				if (xp !== null) patch.xp = xp;

				if (!Object.keys(patch).length) {
					await replyEphemeral(interaction, { content: 'Nothing to update: pass at least one option (hp, hp_max, xp).', ephemeral: true });
					return;
				}

				const updated = await updateCharacter({ id: record.id, patch });
				const embed = await renderCharacterSheetEmbed(updated);
				await replyEphemeral(interaction, { content: 'Updated character.', embeds: [embed], ephemeral: true });
				return;
			}

			if (sub === 'mod') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char mod`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					const hp = interaction.options.getInteger('hp');
					const hpMax = interaction.options.getInteger('hp_max');
					const xp = interaction.options.getInteger('xp');
					setPending(interaction.user.id, { action: 'mod', payload: { deltas: { hp, hp_max: hpMax, xp } } });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'mod' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}
				if (record.guild_id !== interaction.guildId) {
					await replyEphemeral(interaction, { content: 'That character is not from this server.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id && !isGm) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}

				const patch = {};
				for (const field of ['hp', 'hp_max', 'xp']) {
					const delta = interaction.options.getInteger(field);
					if (delta === null) continue;
					const current = Number(record[field] ?? 0);
					patch[field] = current + delta;
				}

				const updated = await updateCharacter({ id: record.id, patch });
				const embed = await renderCharacterSheetEmbed(updated);
				await replyEphemeral(interaction, { content: 'Modified character.', embeds: [embed], ephemeral: true });
				return;
			}

			if (group === 'condition' && sub === 'add') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char condition add`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					const name = interaction.options.getString('name');
					setPending(interaction.user.id, { action: 'cond_add', payload: { name } });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'cond_add' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id && !isGm) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}
				const name = interaction.options.getString('name');
				await addCondition({ characterId: record.id, name });
				const updated = await getCharacterById({ id: record.id });
				const embed = await renderCharacterSheetEmbed(updated);
				await replyEphemeral(interaction, { content: `Added condition: **${name}**`, embeds: [embed], ephemeral: true });
				return;
			}

			if (group === 'condition' && sub === 'remove') {
				const record = await resolveCharRecord();
				if (!record) {
					await replyEphemeral(interaction, { content: 'No active character set. Use `/char active target:<name|id>` or pass a target to `/char condition remove`.', ephemeral: true });
					return;
				}
				if (record.kind === 'ambiguous') {
					const name = interaction.options.getString('name');
					setPending(interaction.user.id, { action: 'cond_remove', payload: { name } });
					await replyEphemeral(interaction, disambiguationMessage({ target: record.target, matches: record.matches, action: 'cond_remove' }));
					return;
				}
				if (record.kind === 'none') {
					await replyEphemeral(interaction, { content: `No character found matching **${record.target}**.`, ephemeral: true });
					return;
				}
				if (record.kind === 'missing') {
					await replyEphemeral(interaction, { content: 'No active character set.', ephemeral: true });
					return;
				}
				if (record.owner_user_id !== interaction.user.id && !isGm) {
					await replyEphemeral(interaction, { content: 'You do not own that character.', ephemeral: true });
					return;
				}
				const name = interaction.options.getString('name');
				const res = await removeCondition({ characterId: record.id, name });
				const updated = await getCharacterById({ id: record.id });
				const embed = await renderCharacterSheetEmbed(updated);
				await replyEphemeral(interaction, { content: `Removed condition: **${name}** (removed ${res.deleted})`, embeds: [embed], ephemeral: true });
				return;
			}

			await replyEphemeral(interaction, { content: 'Unknown subcommand.', ephemeral: true });
		}
		catch (err) {
			// Log the PocketBase status/data server-side; the user gets something human.
			console.error(err);
			await replyEphemeral(interaction, { content: 'Something went wrong on my end — try that again. If it keeps happening, let Kaia know.', ephemeral: true });
		}
	},
};
