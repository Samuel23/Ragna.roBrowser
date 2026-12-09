import { afterEach, describe, expect, it } from 'vitest';
import { effectLists, CLIENT_EFFECT_IDS } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { EFFECT_LISTS_CLASSES } from 'Renderer/Effects/RagEffect/gen/EffectListsIds.gen.js';
import { setRandSource } from 'Renderer/Effects/RagEffect/CppRuntime.js';
// registers EffectLifetime and the other free functions the classes call
import 'Renderer/Effects/RagEffect/RagEffect.js';

// The skill effects of the client's CEffect family converted with tools/cpp2js: each id the client gives the
// class (EffectLists::RegisterAllocators) spawns it, and it runs and draws without the converter's stubs

const CLASSES = [
	'CSunStanceEffect',
	'CSoulUnityEffect',
	'CSoulCollectEffect',
	'CEnergyOrbEffect',
	'CStarEmperorEffect',
	'CCherryBlossomEffect',
	'CCloudKillEffect',
	'CBindTrapEffect',
	'CRotateItemEffect',
	'CRotateLineEffect',
	'CScatterEffect',
	'CSquareRangeEffect',
	'CCellRangeEffect',
	'CCommonFloorEffect',
	'CFriggSongEffect',
	'CRectUpEffect',
	'CPowderingEffect',
	'CMapChainEffect',
	'CStormKickEffect',
	'CLightSphereEffect',
	'CTetraBallEffect',
	'CNyanggrassEffect',
	'CEZ2STRScreenEffect',
	'CSpriteEffect',
	'CThrowItemEffect',
	'CHealEffect',
	'CDropItemEffect',
	'CSevereRainStorm',
	'CCrimsonArrowEffect',
	'CMeteorEffect',
	'CAcidifiedThrow',
	'CRandomOptEffect',
	'CViolentQuakeEffect',
	'CRandomHitEffect',
	'CGravityControlEffect',
	'CCurseOfCubeEffect',
	'CAxeBoomerang',
	'CWarningPlaneEffect',
	'CTunaPartyEffect',
	'CStemSpearEffect',
	'CRootTwistEffect',
	'CRichsCoinEffect',
	'CSvgSpiritEffect',
	'CNewCloudKillEffect',
	'CSpriteMableEffect',
	'CStormCannonEffect',
	'CTriangleShotArrow',
	'CShadowExceedNew',
	'CServantWeaponNewEffect',
	'CServantWeaponEffect',
	'CSavageImpactEffect',
	'CPneumaticusProcellaEffect',
	'CPetitioEffect',
	'CJupitelThunderHit',
	'CHawkVumerangEffect',
	'CGaleStorm',
	'CFuumaShouakuEffect',
	'CFullScreenEffect',
	'CFloralFlareRoad',
	'CFallenAngelEffect',
	'CEternalSlashCountEffect',
	'CEternalSlashAttackEffect',
	'CDancingKnifeEffect',
	'CCylinderEffect',
	'CCresciveBolt',
	'CCompetentia',
	'CClimaxEffect',
	'CChargingPierceEffect',
	'CChangeSizeEffect',
	'CCartCannon',
	'CBlastForge',
	'CAstralStrikeEffect',
	'CThunderingOrb',
	'CWindBomb',
	'CFootprintEffect',
	'CFootprintStrEffect',
	'CTalismanMarkEffect',
	'CChargingPierceNewEffect',
	'CCaneOfEvilEyeEffect',
	'CSprArrowEffect',
	'CShadowExceed',
	'CJupitelThunderStormEffect',
	'CShowEffect',
	'CAMachineEffect',
	'CFromTheAbyssEffect',
	'CEvilLandEffect',
	'CChopChopClawMarks'
];

afterEach(() => {
	for (const list of [...effectLists.active.values()]) {
		for (const effect of [...list]) {
			effectLists.Retire(effect);
		}
	}
	effectLists.ClearIndexed();
	setRandSource(null);
});

describe('skill effect classes', () => {
	for (const name of CLASSES) {
		for (const id of EFFECT_LISTS_CLASSES[name]) {
			it(`${name} plays effect ${id}`, () => {
				expect(CLIENT_EFFECT_IDS).toContain(id);
				let seed = 1;
				setRandSource(() => (seed = (seed * 1103515245 + 12345) & 0x7fff));
				const effect = effectLists.Spawn(0, id, { x: 10, y: 0, z: 20 });
				expect(effect).toBeTruthy();
				expect(effect.constructor.name).not.toBe('CEffect');
				for (let frame = 0; frame < 120 && effect.IsAlive(); ++frame) {
					effect.Update(0);
					effect.UpdateVisibility();
					effect.Render();
				}
			});
		}
	}
});
