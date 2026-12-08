/**
 * @module Renderer/Effects/RagEffect/ClientEffect
 *
 * The client's other effect family: CEffect objects that EffectLists
 * (g_effectMgr) spawns on an actor and updates each tick, drawing CParticle
 * quads. Here the max level auras (CLevel99Effect, CLevel99Orb1Effect,
 * CLevel99Orb2Effect, CLevel150Effect, CLevel150SubEffect), the chimney smoke
 * and the map emitters the EffectTool scripts set up (CEmitterEffect,
 * CAnimatedEmitterEffect, CMagicFloorEffect, CEvilsPawEffect, CWindEffect), converted from
 * rodecomp (gen/*.gen.js); the objects, the particle pools and the effect
 * manager are written here from the client's Effect.cpp, Particle.cpp,
 * ParticlePool.cpp, EffectMemoryMgr.cpp and EffectLists.cpp.
 */

import * as rt from './CppRuntime.js';
import { Matrix, makeArray, makeStruct, vec3, vset } from './CppRuntime.js';
import { EF } from './RagEffectData.js';
import { textureLoading } from './PrimRenderQueue.js';
import { ParticleMethods } from './gen/Particle.gen.js';
import { Level99EffectMethods } from './gen/Level99Effect.gen.js';
import { Level99Orb1EffectMethods } from './gen/Level99Orb1Effect.gen.js';
import { Level99Orb2EffectMethods } from './gen/Level99Orb2Effect.gen.js';
import { Level150EffectMethods } from './gen/Level150Effect.gen.js';
import { Level150SubEffectMethods } from './gen/Level150SubEffect.gen.js';
import { SpriteParticleMethods } from './gen/SpriteParticle.gen.js';
import { EZ2STRParticleMethods } from './gen/EZ2STRParticle.gen.js';
import { SmokeEffectMethods } from './gen/SmokeEffect.gen.js';
import { EmitterEffectMethods } from './gen/EmitterEffect.gen.js';
import { AnimatedEmitterEffectMethods } from './gen/AnimatedEmitterEffect.gen.js';
import { MagicFloorEffectMethods } from './gen/MagicFloorEffect.gen.js';
import { EvilsPawEffectMethods } from './gen/EvilsPawEffect.gen.js';
import { WindEffectMethods } from './gen/WindEffect.gen.js';
import { SunStanceEffectMethods } from './gen/SunStanceEffect.gen.js';
import { SoulUnityEffectMethods } from './gen/SoulUnityEffect.gen.js';
import { SoulCollectEffectMethods } from './gen/SoulCollectEffect.gen.js';
import { EnergyOrbEffectMethods } from './gen/EnergyOrbEffect.gen.js';
import { StarEmperorEffectMethods } from './gen/StarEmperorEffect.gen.js';
import { CherryBlossomEffectMethods } from './gen/CherryBlossomEffect.gen.js';
import { CloudKillEffectMethods } from './gen/CloudKillEffect.gen.js';
import { BindTrapEffectMethods } from './gen/BindTrapEffect.gen.js';
import { RotateItemEffectMethods } from './gen/RotateItemEffect.gen.js';
import { RotateLineEffectMethods } from './gen/RotateLineEffect.gen.js';
import { ScatterEffectMethods } from './gen/ScatterEffect.gen.js';
import { SquareRangeEffectMethods } from './gen/SquareRangeEffect.gen.js';
import { CellRangeEffectMethods } from './gen/CellRangeEffect.gen.js';
import { CommonFloorEffectMethods } from './gen/CommonFloorEffect.gen.js';
import { FriggSongEffectMethods } from './gen/FriggSongEffect.gen.js';
import { RectUpEffectMethods } from './gen/RectUpEffect.gen.js';
import { PowderingEffectMethods } from './gen/PowderingEffect.gen.js';
import { MapChainEffectMethods } from './gen/MapChainEffect.gen.js';
import { LightSphereEffectMethods } from './gen/LightSphereEffect.gen.js';
import { SpriteEffectMethods } from './gen/SpriteEffect.gen.js';
import { ThrowItemEffectMethods } from './gen/ThrowItemEffect.gen.js';
import { HealEffectMethods } from './gen/HealEffect.gen.js';
import { TriangleShotArrowMethods } from './gen/TriangleShotArrow.gen.js';
import { ShadowExceedNewMethods } from './gen/ShadowExceedNew.gen.js';
import { ServantWeaponNewEffectMethods } from './gen/ServantWeaponNewEffect.gen.js';
import { ServantWeaponEffectMethods } from './gen/ServantWeaponEffect.gen.js';
import { SavageImpactEffectMethods } from './gen/SavageImpactEffect.gen.js';
import { PneumaticusProcellaEffectMethods } from './gen/PneumaticusProcellaEffect.gen.js';
import { PetitioEffectMethods } from './gen/PetitioEffect.gen.js';
import { JupitelThunderHitMethods } from './gen/JupitelThunderHit.gen.js';
import { HawkVumerangEffectMethods } from './gen/HawkVumerangEffect.gen.js';
import { GaleStormMethods } from './gen/GaleStorm.gen.js';
import { FuumaShouakuEffectMethods } from './gen/FuumaShouakuEffect.gen.js';
import { FullScreenEffectMethods } from './gen/FullScreenEffect.gen.js';
import { FloralFlareRoadMethods } from './gen/FloralFlareRoad.gen.js';
import { FallenAngelEffectMethods } from './gen/FallenAngelEffect.gen.js';
import { EternalSlashCountEffectMethods } from './gen/EternalSlashCountEffect.gen.js';
import { EternalSlashAttackEffectMethods } from './gen/EternalSlashAttackEffect.gen.js';
import { DancingKnifeEffectMethods } from './gen/DancingKnifeEffect.gen.js';
import { CylinderEffectMethods } from './gen/CylinderEffect.gen.js';
import { CresciveBoltMethods } from './gen/CresciveBolt.gen.js';
import { CompetentiaMethods } from './gen/Competentia.gen.js';
import { ClimaxEffectMethods } from './gen/ClimaxEffect.gen.js';
import { ChargingPierceEffectMethods } from './gen/ChargingPierceEffect.gen.js';
import { ChangeSizeEffectMethods } from './gen/ChangeSizeEffect.gen.js';
import { CartCannonMethods } from './gen/CartCannon.gen.js';
import { BlastForgeMethods } from './gen/BlastForge.gen.js';
import { AstralStrikeEffectMethods } from './gen/AstralStrikeEffect.gen.js';
import { BezierArcThrowEffectMethods } from './gen/BezierArcThrowEffect.gen.js';
import { FootprintEffectMethods } from './gen/FootprintEffect.gen.js';
import { FootprintStrEffectMethods } from './gen/FootprintStrEffect.gen.js';
import { TalismanMarkEffectMethods } from './gen/TalismanMarkEffect.gen.js';
import { ChargingPierceNewEffectMethods } from './gen/ChargingPierceNewEffect.gen.js';
import { CaneOfEvilEyeEffectMethods } from './gen/CaneOfEvilEyeEffect.gen.js';
import { SprArrowEffectMethods } from './gen/SprArrowEffect.gen.js';
import { ShadowExceedMethods } from './gen/ShadowExceed.gen.js';
import { JupitelThunderStormEffectMethods } from './gen/JupitelThunderStormEffect.gen.js';
import { EZ2STREffectExMethods } from './gen/EZ2STREffectEx.gen.js';
import { ChopChopClawMarksMethods } from './gen/ChopChopClawMarks.gen.js';
import { ShowEffectMethods } from './gen/ShowEffect.gen.js';
import { AMachineEffectMethods } from './gen/AMachineEffect.gen.js';
import { FromTheAbyssEffectMethods } from './gen/FromTheAbyssEffect.gen.js';
import { EvilLandEffectMethods } from './gen/EvilLandEffect.gen.js';
import { DropItemEffectMethods } from './gen/DropItemEffect.gen.js';
import { SevereRainStormMethods } from './gen/SevereRainStorm.gen.js';
import { CrimsonArrowEffectMethods } from './gen/CrimsonArrowEffect.gen.js';
import { MeteorEffectMethods } from './gen/MeteorEffect.gen.js';
import { AcidifiedThrowMethods } from './gen/AcidifiedThrow.gen.js';
import { RandomOptEffectMethods } from './gen/RandomOptEffect.gen.js';
import { ViolentQuakeEffectMethods } from './gen/ViolentQuakeEffect.gen.js';
import { RandomHitEffectMethods } from './gen/RandomHitEffect.gen.js';
import { GravityControlEffectMethods } from './gen/GravityControlEffect.gen.js';
import { CurseOfCubeEffectMethods } from './gen/CurseOfCubeEffect.gen.js';
import { AxeBoomerangMethods } from './gen/AxeBoomerang.gen.js';
import { WarningPlaneEffectMethods } from './gen/WarningPlaneEffect.gen.js';
import { TunaPartyEffectMethods } from './gen/TunaPartyEffect.gen.js';
import { StemSpearEffectMethods } from './gen/StemSpearEffect.gen.js';
import { RootTwistEffectMethods } from './gen/RootTwistEffect.gen.js';
import { RichsCoinEffectMethods } from './gen/RichsCoinEffect.gen.js';
import { SvgSpiritEffectMethods } from './gen/SvgSpiritEffect.gen.js';
import { NewCloudKillEffectMethods } from './gen/NewCloudKillEffect.gen.js';
import { SpriteMableEffectMethods } from './gen/SpriteMableEffect.gen.js';
import { StormCannonEffectMethods } from './gen/StormCannonEffect.gen.js';
import { TetraBallEffectMethods } from './gen/TetraBallEffect.gen.js';
import { NyanggrassEffectMethods } from './gen/NyanggrassEffect.gen.js';
import { EZ2STRScreenEffectMethods } from './gen/EZ2STRScreenEffect.gen.js';
import { StormKickEffectMethods } from './gen/StormKickEffect.gen.js';
import { EFFECT_LISTS_CLASSES } from './gen/EffectListsIds.gen.js';
import { getSprite, getAction } from './SpriteResource.js';

/** RenderVertex::Reset */
function resetVertex(vertex) {
	vertex.x = 0;
	vertex.y = 0;
	vertex.z = 0;
	vertex.rhw = 0;
	vertex.diffuse = 0;
	vertex.specular = 0xff000000;
	vertex.u = 0;
	vertex.v = 0;
}

/** RenderPrimitive::RenderPrimitive: its own quad, a triangle strip */
function makePrimitive() {
	const primitive = rt.g_renderer.primitives.AcquireLocal();
	primitive.quad.forEach(resetVertex);
	primitive.primitiveType = 5; // D3DPT_TRIANGLESTRIP
	return primitive;
}

/**
 * CParticle (Particles/Particle.h): the unions are views of one stored member
 * (animationValues, offset)
 */
let particleSerial = 0;
/** the longest a particle waits for its textures (CEZ2STRParticle.Process) */
const TEXTURE_WAIT_MS = 2000;

export class CParticle {
	constructor(position, flags) {
		// its place in memory: ParticlePool orders its particles by it (a std::map of pointers). The client's
		// are heap addresses; here the order they were made in.
		this.address = ++particleSerial;
		this.effectId = 0;
		this.groupIndex = 0;
		this.columnIndex = 0;
		this.rowIndex = 0;
		this.auxiliaryIndex = 0;
		this.texture = null;
		this.flags = flags;
		this.scale = 0;
		this.position = vec3(position.x, position.y, position.z);
		this.motionVelocity = vec3();
		this.red = 0;
		this.green = 0;
		this.blue = 0;
		this.alpha = 0;
		this.effectParameter = 0;
		this.phaseParameter = 0;
		this.angleParameter = 0;
		this.animationValues = new Float32Array(21);
		this.animationParameters = this.animationValues.subarray(1);
		this.animationState = 0;
		this.frameIndex = 0;
		this.speedParameter = 0;
		this.angle = 0;
		this.auxiliaryParameter = 0;
		this.life = 0;
		this.offset = vec3();
		this.originX = 0;
		this.originY = 0;
		this.originZ = 0;
		this.elapsedFrames = 0;
		this.renderOptions = 0;
		this.primitive = makePrimitive();
		this.rotation = new Matrix();
		this.transform = new Matrix();
		this.vertices = makeArray(4, () => makeStruct('RenderVertex'));
		this.vertices.forEach(resetVertex);
		this.corners = makeArray(4, () => vec3());
		this.sourceBlend = 0;
		this.destinationBlend = 0;
		this.poolIndex = 0;
		this.depthOffset = 0;
		this.Reset();
	}

	get animationParameter() {
		return this.animationValues[0];
	}
	set animationParameter(value) {
		this.animationValues[0] = value;
	}
	get offsetX() {
		return this.offset.x;
	}
	set offsetX(value) {
		this.offset.x = Math.fround(value);
	}
	get offsetY() {
		return this.offset.y;
	}
	set offsetY(value) {
		this.offset.y = Math.fround(value);
	}
	get offsetZ() {
		return this.offset.z;
	}
	set offsetZ(value) {
		this.offset.z = Math.fround(value);
	}

	/** CParticle::Render's two overloads (ParticleQuad, or its fields) */
	Render(...args) {
		return args.length === 1 ? this.Render$1(args[0]) : this.Render$7(...args);
	}

	/** ResetParticle */
	Reset() {
		this.red = 0xff;
		this.green = 0xff;
		this.blue = 0xff;
		this.scale = 1;
		this.speedParameter = 0;
		this.texture = null;
		this.alpha = 0xff;
		this.angle = 0;
		this.life = 0;
		this.auxiliaryParameter = 0;
		this.auxiliaryIndex = 0;
		this.elapsedFrames = 0;
		this.renderOptions = 0;
		vset(this.offset, vec3());
		this.sourceBlend = 5;
		this.destinationBlend = 2;
		// primitive = RenderPrimitive(): its operator= copies the quad only
		this.primitive.quad.forEach(resetVertex);
		this.transform.Identity();
		this.depthOffset = 0;
		for (let i = 0; i < 4; ++i) {
			this.vertices[i].x = 0;
			this.vertices[i].y = 0;
			this.vertices[i].z = 0;
			vset(this.corners[i], vec3());
		}
		this.InitParticleQuad(this.vertices);
	}

	ReleaseResource() {}
}
for (const [name, method] of Object.entries(ParticleMethods)) {
	if (name !== 'Construct' && name !== 'Reset') {
		CParticle.prototype[name] = method;
	}
}

/** CSpriteParticle (Particles/SpriteParticle.h): a particle drawing the cells of an .act frame */
export class CSpriteParticle extends CParticle {
	/** CSpriteParticle::Reset (CParticle's constructor calls it before this one's fields exist) */
	Reset() {
		super.Reset();
		this.velocity = this.velocity || vec3();
		this.spriteName = null;
		this.actionName = null;
		this._sprite = null;
		this._action = null;
		this.frameDelay = 0;
		this.spin = 0;
		this.acceleration = this.acceleration || 0;
		this.velocity.x = 0;
		this.velocity.y = 0;
		this.velocity.z = 0;
		this.animation = 0;
		this.frame = 0;
		this.loopMode = 0; // MT_LOOP
		this.applyActorExtent = 0;
		this.applyActorLift = 0;
		this.screenOffsetX = 0;
		this.screenOffsetY = 0;
		this.actorId = 0;
	}

	/**
	 * the CSprRes / CActRes: the client has them at once, here they load in the
	 * background and the particle draws nothing until they are in
	 */
	get sprite() {
		if (!this._sprite && this.spriteName) {
			this._sprite = getSprite(this.spriteName);
		}
		return this._sprite;
	}
	get action() {
		if (!this._action && this.actionName) {
			this._action = getAction(this.actionName, this.spriteName);
		}
		return this._action;
	}

	SetSprite(name) {
		this.spriteName = name;
		this._sprite = null;
	}

	SetAction(name) {
		this.actionName = name;
		this._action = null;
	}
}
for (const [name, method] of Object.entries(SpriteParticleMethods)) {
	if (!['Construct', 'Reset', 'SetSprite', 'SetAction'].includes(name)) {
		CSpriteParticle.prototype[name] = method;
	}
}

/**
 * CEZ2STRParticle (Particles/Particle.h): a particle playing an EZ2 .str animation (TetraBall, Nyanggrass,
 * the 4th-job classes). The client loads the .str at once; here the first Open starts the download, and
 * the particle waits for it (Process) instead of dying without its resource.
 */
export class CEZ2STRParticle extends CParticle {
	/** CParticle's constructor calls Reset before this one's fields exist: Clear's members, made here */
	Reset() {
		super.Reset();
		this.m_res = null;
		this.m_data = null;
		this.m_transforms = this.m_transforms || makeArray(128, () => makeStruct('EZeffectTransform'));
		this.m_finishedClips = 0;
		this.m_clipLimit = 0;
		this.m_active = this.m_active || new Array(128).fill(false);
		this.m_cursors = this.m_cursors || new Int32Array(128);
		this.m_screen = this.m_screen || vec3();
		this.m_frame = 0;
		this.m_loop = 0;
		this.m_hold = 0;
		this.m_name = '';
		this.m_texturePrefix = '';
		this.m_endFrame = 0;
		this.m_counting = false;
		this.m_lifeTime = 0;
		this.m_repeat = 0;
		this.m_delay = 0;
		this.m_angle = 0;
		this.m_pitch = 0;
		this.m_yaw = 0;
		this.m_scale = 1;
		this.m_alpha = 1;
		this.m_windowId = -1;
		this.m_attachToWindow = false;
		this.m_visible = true;
		this.m_windowOffset = this.m_windowOffset || vec3();
		vset(this.m_windowOffset, vec3());
		this.m_followActor = false;
		this.m_actorId = 0;
		this.m_groundHeight = -1000;
		this.m_shiftX = 0;
		this.m_shiftY = 0;
		this.m_lift = 0;
		this.m_flipX = 0;
		this.m_flipY = 0;
		this.m_repeatFrame = 0;
		this.m_followGround = 0;
		this.m_screenShiftX = 0;
		this.m_screenShiftY = 0;
		this._pending = null;
	}

	/** SubmitParticlePrimitive: the particle's primitive to the renderer */
	submit(primitive, flags) {
		rt.g_renderer.Submit(primitive, flags);
	}

	/** CEZ2STRParticle::ResolvePath: the min_ .str of the "minimum effects" option, when the GRF has it */
	ResolvePath(name) {
		return name;
	}

	/** CEZ2STRParticle::Open: the .str and the directory its textures are named from (_splitpath) */
	Open(name) {
		this.m_res = rt.ResourceMgrInstance().Load(name);
		this.m_name = name;
		this._pending = this.m_res ? null : name;
		this.m_texturePrefix = name.slice(0, name.lastIndexOf('\\') + 1);
		this._texturesSince = 0;
		this._texturesReady = false;
		this.Restart();
	}

	/**
	 * Whether every texture of the .str's clips is in (asking for them starts their loads). The client
	 * loads them with the .str; roBrowser's come in the background, and a particle that ran meanwhile
	 * dropped whole layers on its first play (Shadow Hunting's slashes, Soul of Heaven and Earth's swirl).
	 */
	texturesLoaded() {
		const data = this.m_res && this.m_res.data;
		if (!data) {
			return true;
		}
		let loaded = true;
		for (const clip of data.clips) {
			for (let i = 0; i < clip.textureCount; ++i) {
				const handle = this.m_texturePrefix.length ? clip.Texture(i, this.m_texturePrefix) : clip.Texture(i);
				if (handle && textureLoading(handle.name)) {
					loaded = false;
				}
			}
		}
		return loaded;
	}

	Process(x, y, z) {
		if (!this.m_res && this._pending) {
			// still downloading: the client would have had it from the start
			this.m_res = rt.ResourceMgrInstance().Load(this._pending);
			if (!this.m_res) {
				return true;
			}
			this._pending = null;
			this.Restart();
		}
		if (this.m_res && !this._texturesReady) {
			// held at its start, as for the .str, until its textures are in (at most TEXTURE_WAIT_MS: a
			// missing file never reports)
			const now = performance.now();
			if (!this._texturesSince) {
				this._texturesSince = now;
			}
			if (!this.texturesLoaded() && now - this._texturesSince < TEXTURE_WAIT_MS) {
				return true;
			}
			this._texturesReady = true;
		}
		return EZ2STRParticleMethods.Process.call(this, x, y, z);
	}
}
for (const [name, method] of Object.entries(EZ2STRParticleMethods)) {
	if (!['Construct', 'Reset', 'ResolvePath', 'Open', 'Process'].includes(name) && !(name in CEZ2STRParticle.prototype)) {
		CEZ2STRParticle.prototype[name] = method;
	}
}

/**
 * CMultiTexParticle (NyanggrassEffect.cpp): a ground cell drawn with a texture times a second one
 * (CEvilLandEffect), through CRenderer::SubmitAuxiliaryPrimitive. Written out here: its Render hands
 * `&corners[0].x` to GroundGeometry::TerrainCellCorners as a float array.
 */
export class CMultiTexParticle extends CParticle {
	/** CMultiTexParticle::Reset (CParticle's constructor calls it before this one's fields exist) */
	Reset() {
		super.Reset();
		// LightmappedBuffer: a triangle strip (LightmappedCommand's constructor)
		this.command = this.command || {
			vertices: null,
			vertexCount: 0,
			indices: null,
			indexCount: 0,
			texture: null,
			lightmap: null,
			primitiveType: 5
		};
		this.uv1 = this.uv1 || makeArray(4, () => [0, 0]);
		this.uv2 = this.uv2 || makeArray(4, () => [0, 0]);
		this.texture1 = null;
		this.texture2 = null;
		this.offsetU = 0;
		this.offsetV = 0;
	}

	ReleaseResource() {}

	/** CMultiTexParticle::AllocateVertices: count MultiTexVertex (white diffuse and specular) */
	AllocateVertices(count) {
		this.command.indices = null;
		this.command.indexCount = 0;
		this.command.vertexCount = count;
		this.command.vertices = makeArray(count, () => ({
			x: 0,
			y: 0,
			z: 0,
			rhw: 0,
			diffuse: 0xffffffff,
			specular: 0xffffffff,
			u: 0,
			v: 0,
			lightU: 0,
			lightV: 0
		}));
	}

	/** CMultiTexParticle::Render: the GAT cell's four corners, projected, with both texture coordinates */
	Render(column, row) {
		const corners = new Array(12).fill(0);
		if (!rt.TerrainCellCorners(column, row, corners)) {
			return;
		}
		this.command.texture = this.texture1;
		this.command.lightmap = this.texture2;
		const cameraMatrix = rt.g_modeMgr.GetGameMode().camera.frame.view.values;
		for (let i = 0; i < 4; ++i) {
			const vertex = this.command.vertices[i];
			rt.g_renderer.Project({ x: corners[i * 3], y: corners[i * 3 + 1], z: corners[i * 3 + 2] }, cameraMatrix, vertex);
			vertex.z = Math.fround(vertex.z - 0.000030517578125);
			vertex.diffuse = 0xffffffff;
			vertex.u = Math.fround(this.uv1[i][0] + this.offsetU);
			vertex.v = Math.fround(this.uv1[i][1] + this.offsetV);
			vertex.lightU = this.uv2[i][0];
			vertex.lightV = this.uv2[i][1];
		}
		rt.g_renderer.SubmitAuxiliaryPrimitive(this.command);
	}
}

/** CEffectMemoryPool<T>: freed particles are handed out again, oldest first, after Reset */
function particlePool(Class, poolIndex) {
	const free = [];
	return {
		create(position, flags) {
			let particle;
			if (free.length) {
				particle = free.shift();
				particle.Reset();
			} else {
				particle = new Class(vec3(), -1);
			}
			particle.poolIndex = poolIndex;
			vset(particle.position, position);
			particle.flags = flags;
			return particle;
		},
		free(particle) {
			particle.ReleaseResource();
			free.push(particle);
		}
	};
}
rt.bindParticles(
	particlePool(CParticle, 0),
	particlePool(CSpriteParticle, 1),
	particlePool(CEZ2STRParticle, 2),
	particlePool(CMultiTexParticle, 3)
);

/** CEffect (Effects/Core/Effect.h): the base of the family */
export class CEffect {
	constructor(id) {
		this.id = id;
		this.position = new Float32Array(3);
		this.sourcePosition = new Float32Array(3);
		this.actor = 0;
		this.sourceActor = 0;
		this.frame = 0;
		this.effectLifetime = 60;
		this.effectArgument = 1;
		this.outsideRange = 0;
		this.range = 130;
		this.effectLevel = -1;
		// set by the map's EffectTool script (SetMagicFloorInfo, SetOtherEffectInfo): the client leaves them as
		// the heap had them until then
		this.areaSize = 0;
		this.scaleParameter = 0;
		this.baseAngle = 0;
		this.rotationParameter = 0;
		this.baseAlpha = 0;
		this.fadeAlpha = 0;
		this.heights = new Float32Array(21);
		this.events = [];
		this.retained = 0;
		this.emissionStopped = 0;
		this.forceRender = 0;
		this.instanceId = 0;
		this.headAttached = 0;
	}

	/** the union of position: a vector3d of it (read: CreateParticle copies it) */
	get positionVector() {
		return vec3(this.position[0], this.position[1], this.position[2]);
	}
	set positionVector(value) {
		this.position[0] = value.x;
		this.position[1] = value.y;
		this.position[2] = value.z;
	}
	get sourcePositionVector() {
		return vec3(this.sourcePosition[0], this.sourcePosition[1], this.sourcePosition[2]);
	}

	Open() {}
	OnProcess() {}
	Render() {}
	Close() {}
	InitEvents() {}
	ResetParticles() {}
	SetColor() {}
	SetSourceBlend() {}
	SetDestinationBlend() {}
	SetParticleTexture() {}

	SetId(id) {
		this.id = id;
	}

	SetActor(aid) {
		this.actor = aid;
	}

	/** CEffect::SetSourceActor: the source actor and where it stands, when it exists */
	SetSourceActor(aid) {
		const source = aid ? findActor(aid) : null;
		if (source) {
			this.sourceActor = aid;
			const at = source.render.position;
			this.sourcePosition[0] = at.x;
			this.sourcePosition[1] = at.y;
			this.sourcePosition[2] = at.z;
		}
	}

	/** CEffect::AddEvent: a sound (kind 0) or a screen shake (kind 1) on a frame */
	AddEvent(kind, text, frame, argument) {
		this.events.push({ kind, text: text || '', frame, argument });
	}

	/** CEffect::SetEventFrame: move the first event of the kind to the frame (a delayed effect's sound) */
	SetEventFrame(kind, frame) {
		const event = this.events.find(e => e.kind === kind);
		if (event) {
			event.frame = frame;
		}
	}

	IsAlive() {
		return this.ActorExists();
	}

	ActorExists() {
		return this.actor === 0 || !!findActor(this.actor);
	}

	IsFinished() {
		return this.frame >= this.effectLifetime;
	}

	/** CEffect::InRange: within range of the player */
	InRange() {
		const player = rt.g_modeMgr.GetGameMode().scene.player;
		const at = player && player.render ? player.render.position : vec3();
		const f = Math.fround;
		const x = f(at.x - this.position[0]);
		const y = f(at.y - this.position[1]);
		const z = f(at.z - this.position[2]);
		const distance = f(Math.sqrt(f(f(f(y * y) + f(x * x)) + f(z * z))));
		return distance < this.range;
	}

	/** CEffect::CheckRange */
	CheckRange() {
		this.outsideRange = this.InRange() ? 0 : 1;
	}

	/** CEffect::Update: follow the actor, play the frame's events, then a tick */
	Update(aid) {
		const actor = findActor(aid);
		if (actor) {
			this.positionVector = actor.render.position;
		}
		this.CheckRange();
		if (this.outsideRange) {
			return;
		}
		for (const event of this.events) {
			if (event.frame !== this.frame) {
				continue;
			}
			if (event.kind === 0) {
				if (event.text) {
					const player = rt.g_modeMgr.GetGameMode().scene.player;
					const at = player && player.render ? player.render.position : vec3();
					rt.g_soundMgr.PlayWave(
						event.text,
						Math.fround(this.position[0] - at.x),
						event.argument,
						Math.fround(this.position[2] - at.z),
						250,
						40,
						1,
						0
					);
				}
			} else if (event.kind === 1) {
				rt.quake();
			}
		}
		this.OnProcess();
		++this.frame;
	}

	/** CEffect::IsVisible: an effect on another character follows its EffectVisible (the effect options) */
	IsVisible() {
		const actor = findActor(this.actor);
		if (!actor || !actor.render || actor.render.isCharacter === 0) {
			return true;
		}
		if (!this.headAttached) {
			if (this.actor === rt.g_session.m_aid) {
				return true;
			}
			if (rt.g_session.IsPvpMap() && rt.g_session.IsPartyMember(actor.render.accountId, true)) {
				return true;
			}
		}
		return typeof actor.EffectVisible === 'function' ? !!actor.EffectVisible() : true;
	}

	/** CEffect::UpdateVisibility */
	UpdateVisibility() {
		// TT_EFFECT_ON_OFF (8), or forceRender (IsForceRenderEffect, which no Lua of this client defines)
		if ((rt.g_serviceOptions.Get(8) || this.forceRender) && this.IsVisible() && !this.outsideRange) {
			this.Render();
		}
	}
}

function findActor(aid) {
	const scene = rt.g_modeMgr.GetGameMode().scene;
	return scene.GetGameActorByAidIncludeMe(aid);
}

function effectClass(methods, id) {
	const Class = class extends CEffect {
		constructor() {
			super(id);
			this.init();
		}
	};
	for (const [name, method] of Object.entries(methods)) {
		if (name !== 'Construct') {
			Class.prototype[name] = method;
		}
	}
	return Class;
}

const CLevel99Effect = effectClass(Level99EffectMethods, EF.EF_LEVEL99);
CLevel99Effect.prototype.init = function () {
	this.previousRingPoints = makeArray(2, () => makeStruct('EffectPoint'));
	this.sparkles = [];
	this.sprites = [];
};
const CLevel99Orb1Effect = effectClass(Level99Orb1EffectMethods, EF.EF_LEVEL99_ORB1);
CLevel99Orb1Effect.prototype.init = function () {
	this.offsets = makeArray(16, () => makeStruct('EffectPoint'));
	this.particles = [];
};
const CLevel99Orb2Effect = effectClass(Level99Orb2EffectMethods, EF.EF_LEVEL99_ORB2);
CLevel99Orb2Effect.prototype.init = function () {
	this.offsets = makeArray(16, () => makeStruct('EffectPoint'));
	this.particles = [];
};
const CLevel150Effect = effectClass(Level150EffectMethods, 0);
CLevel150Effect.prototype.init = function () {
	this.lastPoints = makeArray(2, () => makeStruct('EffectPoint'));
	this.bubbles = [];
	this.shocks = [];
};
const CLevel150SubEffect = effectClass(Level150SubEffectMethods, 0);
CLevel150SubEffect.prototype.init = function () {
	this.particles = [];
};

const CSmokeEffect = effectClass(SmokeEffectMethods, EF.EF_SMOKE);
CSmokeEffect.prototype.init = function () {
	this.visibleCount = 1;
	this.particles = [];
};

/**
 * ParticlePool (Particles/ParticlePool.cpp): a std::map<CParticle*, bool> of which particles are in use. A map
 * runs in key order, so Acquire hands out the free particle lowest in memory (CParticle.address here).
 */
export class ParticlePool {
	constructor() {
		/** @type {Map<CParticle, boolean>} kept sorted by address */
		this.particles = new Map();
		this.active = 0;
	}

	Acquire() {
		if (this.active >= this.particles.size) {
			return null;
		}
		for (const [particle, used] of this.particles) {
			if (!used) {
				this.particles.set(particle, true);
				++this.active;
				return particle;
			}
		}
		return null;
	}

	Clear() {
		this.particles.clear();
		this.active = 0;
	}

	Release(particle) {
		if (this.particles.get(particle) === true) {
			--this.active;
			this.particles.set(particle, false);
		}
	}

	IsActive(particle) {
		return this.particles.get(particle) === true;
	}

	ActivateAll() {
		for (const particle of this.particles.keys()) {
			this.particles.set(particle, true);
		}
		this.active = this.particles.size;
	}

	DeactivateAll() {
		for (const particle of this.particles.keys()) {
			this.particles.set(particle, false);
		}
		this.active = 0;
	}

	Add(particle) {
		if (this.particles.has(particle)) {
			return;
		}
		const entries = [...this.particles, [particle, false]];
		entries.sort((a, b) => a[0].address - b[0].address);
		this.particles = new Map(entries);
	}

	/** the particles' addresses changed (a capture's replay gives the game's): order again */
	Sort() {
		this.particles = new Map([...this.particles].sort((a, b) => a[0].address - b[0].address));
	}
}

const CEmitterEffect = effectClass(EmitterEffectMethods, EF.EF_EMITTER);
/** CEmitterEffect::CEmitterEffect */
CEmitterEffect.prototype.init = function () {
	this.velocityMin = vec3(-2, 2, -2);
	this.velocityMax = vec3(2, -1, 2);
	this.acceleration = vec3(Math.fround(0.7), -2, 1);
	this.spread = vec3(-1, 2, -1);
	this.emitCarry = 0;
	this.timeScale = Math.fround(1 / 60);
	this.scaleMin = 3;
	this.scaleMax = 8;
	this.lifeMin = 5;
	this.lifeMax = 10;
	this.rateMin = 20;
	this.rateMax = 100;
	this.width = 1;
	this.height = 1;
	this.red = 255;
	this.green = 255;
	this.blue = 255;
	this.alpha = 255;
	this.texture = 'smoke2.bmp';
	this.sourceBlend = 5;
	this.destinationBlend = 2;
	this.count = 40;
	this.particleSpeed = 1;
	this.depth = 1;
	this.billboard = 0;
	this.rotation = new Float32Array(3);
	this.fixedAlpha = 0;
	this.particles = [];
	this.pool = new ParticlePool();
	this.duration = -1;
};
/** CEmitterEffect::SetTexture (inline in the header) */
CEmitterEffect.prototype.SetTexture = function (name) {
	this.texture = name;
};
rt.registerClass('CEffect', CEffect);
rt.registerClass('CEmitterEffect', CEmitterEffect);

class CAnimatedEmitterEffect extends CEmitterEffect {
	init() {
		super.init();
		this.frames = [[], []];
		AnimatedEmitterEffectMethods.Construct.call(this);
	}
}
for (const [name, method] of Object.entries(AnimatedEmitterEffectMethods)) {
	if (name !== 'Construct') {
		CAnimatedEmitterEffect.prototype[name] = method;
	}
}

const CMagicFloorEffect = effectClass(MagicFloorEffectMethods, EF.EF_MAGIC_FLOOR);
CMagicFloorEffect.prototype.init = function () {
	this.lastPoints = makeArray(2, () => makeStruct('EffectPoint'));
	this.unknown_00E4 = makeArray(2, () => makeStruct('EffectPoint'));
	this.floors = [];
	this.particles = [];
};

const CEvilsPawEffect = effectClass(EvilsPawEffectMethods, EF.EF_EVILS_PAW);
/** CEvilsPawEffect::CEvilsPawEffect */
CEvilsPawEffect.prototype.init = function () {
	this.particles = [];
	this.frameDelay = 5;
	this.size = 50;
	this.delayCounter = 5;
	this.offset = vec3(0, -40, 0);
	this.textures = [];
	this.textureIndex = 0;
};

const CWindEffect = effectClass(WindEffectMethods, EF.EF_WIND_EFFECT);
/** CWindEffect::CWindEffect (WindEffect.h's member defaults): rings of 21 segments circling an axis */
CWindEffect.prototype.init = function () {
	this.ringCount = 4;
	this.maxAlpha = 200;
	this.red = 255;
	this.green = 100;
	this.blue = 100;
	this.particleScale = 12;
	this.width = 0.5;
	this.height = 50;
	this.angleSpeed = 5;
	this.arcLength = 200;
	this.rotation = makeStruct('EffectPoint');
	this.sourceBlend = 5;
	this.destinationBlend = 7;
	this.textureName = 'effect\\cloud11.tga';
	this.lastPoints = makeArray(2, () => makeStruct('EffectPoint'));
	this.particles = [];
};
/** CWindEffect::SetTexture (inline in the header) */
CWindEffect.prototype.SetTexture = function (name) {
	this.textureName = name;
};


// Skill effects of the CEffect family (tools/cpp2js), with their constructors' defaults (the headers' members)
const CSunStanceEffect = effectClass(SunStanceEffectMethods, 0);
CSunStanceEffect.prototype.init = function () {
	this.particles = [];
};
const CSoulUnityEffect = effectClass(SoulUnityEffectMethods, 0);
CSoulUnityEffect.prototype.init = function () {
	this.particles = [];
};
const CSoulCollectEffect = effectClass(SoulCollectEffectMethods, 0);
CSoulCollectEffect.prototype.init = function () {
	this.particles = [];
	this.rotationParameter = 0;
};
const CEnergyOrbEffect = effectClass(EnergyOrbEffectMethods, 0);
CEnergyOrbEffect.prototype.init = function () {
	this.count = 0;
	this.mode = 2;
	this.particles = [];
};
const CStarEmperorEffect = effectClass(StarEmperorEffectMethods, 0);
CStarEmperorEffect.prototype.init = function () {
	this.sphere = [];
	this.rings = [];
};
const CCherryBlossomEffect = effectClass(CherryBlossomEffectMethods, 0);
CCherryBlossomEffect.prototype.init = function () {
	this.offsets = makeArray(16, () => makeStruct('EffectPoint'));
	this.petals = [];
};
const CCloudKillEffect = effectClass(CloudKillEffectMethods, 0);
CCloudKillEffect.prototype.init = function () {
	this.particles = [];
	this.sprites = [];
	this.effectLifetime = 9999;
	this.emitting = 1;
	this.particleLifetimeFrames = 10;
	this.spriteLifetimeFrames = 40;
};
const CBindTrapEffect = effectClass(BindTrapEffectMethods, 0);
CBindTrapEffect.prototype.init = function () {
	this.particles = [];
	this.effectLifetime = 8000;
};
const CRotateItemEffect = effectClass(RotateItemEffectMethods, 0);
CRotateItemEffect.prototype.init = function () {
	this.alpha = 0;
	this.angle = 0;
	this.particles = [];
};
const CRotateLineEffect = effectClass(RotateLineEffectMethods, 0);
CRotateLineEffect.prototype.init = function () {
	this.scale = 0;
	this.angle = 0;
	this.spread = 0;
	this.alpha = 0;
	this.started = false;
	this.previous = makeArray(2, () => makeStruct('EffectPoint'));
	this.particles = [];
};
const CScatterEffect = effectClass(ScatterEffectMethods, 0);
CScatterEffect.prototype.init = function () {
	this.particles = [];
};
const CSquareRangeEffect = effectClass(SquareRangeEffectMethods, 0);
CSquareRangeEffect.prototype.init = function () {
	this.size = 1;
	this.resize = 0;
	this.particles = [];
};
const CCellRangeEffect = effectClass(CellRangeEffectMethods, 0);
CCellRangeEffect.prototype.init = function () {
	this.cellSize = 5;
	this.particles = [];
};
const CCommonFloorEffect = effectClass(CommonFloorEffectMethods, 0);
CCommonFloorEffect.prototype.init = function () {
	this.particles = [];
};
const CFriggSongEffect = effectClass(FriggSongEffectMethods, 0);
CFriggSongEffect.prototype.init = function () {
	this.lastInner = makeArray(2, () => makeStruct('EffectPoint'));
	this.particles = [];
	this.effectLifetime = rt.EffectLifetime(EF.EF_WM_FRIGG_SONG);
};
const CRectUpEffect = effectClass(RectUpEffectMethods, 0);
CRectUpEffect.prototype.init = function () {
	this.previousEdge = makeArray(2, () => makeStruct('EffectPoint'));
	this.particleLifetime = 0;
	this.particles = [];
};
const CPowderingEffect = effectClass(PowderingEffectMethods, 0);
CPowderingEffect.prototype.init = function () {
	this.smokeParticles = [];
	this.spriteParticles = [];
	this.particleGridSize = 0;
};
const CMapChainEffect = effectClass(MapChainEffectMethods, 0);
CMapChainEffect.prototype.init = function () {
	this.corners = makeArray(2, () => ({ x: 0, y: 0, z: 0 }));
	this.particles = [];
	this.chainModeA = 2;
	this.chainModeB = 2;
	this.chainModeC = 2;
	this.chainModeD = 2;
	this.chainModeE = 2;
};
const CLightSphereEffect = effectClass(LightSphereEffectMethods, 0);
CLightSphereEffect.prototype.init = function () {
	this.spheres = [];
	this.rays = [];
};
const CTetraBallEffect = effectClass(TetraBallEffectMethods, 0);
CTetraBallEffect.prototype.init = function () {
	this.balls = [null, null, null, null, null];
};
const CNyanggrassEffect = effectClass(NyanggrassEffectMethods, 0);
CNyanggrassEffect.prototype.init = function () {
	this.particles = [];
	this.gridSize = 0;
};
const CSpriteEffect = effectClass(SpriteEffectMethods, 0);
CSpriteEffect.prototype.init = function () {
	this.particles = [];
};
const CThrowItemEffect = effectClass(ThrowItemEffectMethods, 0);
CThrowItemEffect.prototype.init = function () {
	this.travelFrames = 0;
	this.launchDelay = 0;
	this.projectileCount = 1;
	this.trailCount = 4;
	this.heightDelta = 0;
	this.arcHeight = 0;
	this.trailAlpha = 0;
	this.trailRotation = 0;
	this.trail = { x: 0, y: 0, z: 0 };
	this.particles = [];
};
const CHealEffect = effectClass(HealEffectMethods, 0);
CHealEffect.prototype.init = function () {
	this.columnEdge = makeArray(2, () => makeStruct('EffectPoint'));
	this.coneEdge = makeArray(2, () => makeStruct('EffectPoint'));
	this.columnLifetime = 0;
	this.coneLifetime = 0;
	this.spawnTick = 0;
	this.columnParticles = [];
	this.coneParticles = [];
	this.sparkParticles = [];
};
const CDropItemEffect = effectClass(DropItemEffectMethods, 0);
CDropItemEffect.prototype.init = function () {
	this.emitterCount = 2;
	this.emitters = [];
	this.soundPath = 'wav\\effect\\';
	this.soundName = '';
	this.itemPosition = { x: 0, y: 0, z: 0 };
};
const CSevereRainStorm = effectClass(SevereRainStormMethods, 0);
CSevereRainStorm.prototype.init = function () {
	this.emitters = [];
	this.elapsedFrames = 0;
	this.rotationParameter = 0;
};
const CCrimsonArrowEffect = effectClass(CrimsonArrowEffectMethods, 0);
CCrimsonArrowEffect.prototype.init = function () {
	this.emitter = null;
};
const CMeteorEffect = effectClass(MeteorEffectMethods, 0);
CMeteorEffect.prototype.init = function () {
	this.particles = [];
	this.quakeFrame = 12;
};
const CAcidifiedThrow = effectClass(AcidifiedThrowMethods, 0);
CAcidifiedThrow.prototype.init = function () {
	this.projectileEmitter = null;
	this.impactEmitters = new Array(3).fill(null);
	this.active = 0;
	this.trajectoryTime = 0;
	this.impactPosition = { x: 0, y: 0, z: 0 };
};
const CRandomOptEffect = effectClass(RandomOptEffectMethods, 0);
CRandomOptEffect.prototype.init = function () {
	this.offsets = makeArray(2, () => ({ x: 0, y: 0, z: 0 }));
	this.particles = [];
};
const CViolentQuakeEffect = effectClass(ViolentQuakeEffectMethods, 0);
CViolentQuakeEffect.prototype.init = function () {
	this.emitters = [];
};
const CRandomHitEffect = effectClass(RandomHitEffectMethods, 0);
CRandomHitEffect.prototype.init = function () {
	this.active = 1;
	this.emitter = null;
};
const CGravityControlEffect = effectClass(GravityControlEffectMethods, 0);
CGravityControlEffect.prototype.init = function () {
	this.target = null;
	this.heightOffset = 0;
	this.minimumHeightOffset = -20.0;
};
const CCurseOfCubeEffect = effectClass(CurseOfCubeEffectMethods, 0);
CCurseOfCubeEffect.prototype.init = function () {
	this.emitters = [];
	this.spawnPhase = 0;
	this.viewOffsetX = 0;
	this.viewOffsetY = -10.0;
	this.viewOffsetZ = 0;
};
const CAxeBoomerang = effectClass(AxeBoomerangMethods, 0);
CAxeBoomerang.prototype.init = function () {
	this.emitter = null;
	this.alive = 0;
	this.returning = 0;
	this.processCount = 0;
	this.trajectoryTime = 0;
	this.particlePosition = { x: 0, y: 0, z: 0 };
	this.launchPosition = { x: 0, y: 0, z: 0 };
	this.rotationParameter = 0;
};
const CWarningPlaneEffect = effectClass(WarningPlaneEffectMethods, 0);
CWarningPlaneEffect.prototype.init = function () {
	this.emitters = [];
	this.fadingIn = 0;
	this.expireTime = 0;
};
const CTunaPartyEffect = effectClass(TunaPartyEffectMethods, 0);
CTunaPartyEffect.prototype.init = function () {
	this.emitters = [];
};
const CStemSpearEffect = effectClass(StemSpearEffectMethods, 0);
CStemSpearEffect.prototype.init = function () {
	this.emitters = [];
};
const CRootTwistEffect = effectClass(RootTwistEffectMethods, 0);
CRootTwistEffect.prototype.init = function () {
	this.emitters = [];
};
const CRichsCoinEffect = effectClass(RichsCoinEffectMethods, 0);
CRichsCoinEffect.prototype.init = function () {
	this.particles = [];
	this.coins = [];
	this.coinCount = 0;
};
const CSvgSpiritEffect = effectClass(SvgSpiritEffectMethods, 0);
CSvgSpiritEffect.prototype.init = function () {
	this.emitter = null;
};
const CNewCloudKillEffect = effectClass(NewCloudKillEffectMethods, 0);
CNewCloudKillEffect.prototype.init = function () {
	this.circleEmitters = [];
	this.cloudEmitters = [];
	this.smokeEmitters = [];
	this.lightningEmitters = [];
	this.mistEmitters = [];
	this.circleResetTime = 0;
	this.cloudResetTime = 0;
};
const CSpriteMableEffect = effectClass(SpriteMableEffectMethods, 0);
CSpriteMableEffect.prototype.init = function () {
	this.emitters = [];
};
const CStormCannonEffect = effectClass(StormCannonEffectMethods, 0);
CStormCannonEffect.prototype.init = function () {
	this.emitters = [];
	this.direction = { x: 0, y: 0, z: 0 };
	this.origin = { x: 0, y: 0, z: 0 };
	this.speed = 0;
	this.distance = 0;
};
const CTriangleShotArrow = effectClass(TriangleShotArrowMethods, 0);
CTriangleShotArrow.prototype.init = function () {
	this.arrow = null;
	this.step = 0;
	this.delay = 0;
	this.speed = 0;
	this.current = { x: 0, y: 0, z: 0 };
	this.direction = { x: 0, y: 0, z: 0 };
	this.origin = { x: 0, y: 0, z: 0 };
	this.rotationParameter = 0;
};
const CShadowExceedNew = effectClass(ShadowExceedNewMethods, 0);
CShadowExceedNew.prototype.init = function () {
	this.drawBackEmitters = 0;
	this.frontEmitters = [];
	this.backEmitters = [];
};
const CServantWeaponNewEffect = effectClass(ServantWeaponNewEffectMethods, 0);
CServantWeaponNewEffect.prototype.init = function () {
	this.emitters = [];
	this.trails = [];
};
const CServantWeaponEffect = effectClass(ServantWeaponEffectMethods, 0);
CServantWeaponEffect.prototype.init = function () {
	this.offsets = makeArray(5, () => ({ x: 0, y: 0, z: 0 }));
	this.emitters = makeArray(3, () => new Array(5).fill(null));
};
const CSavageImpactEffect = effectClass(SavageImpactEffectMethods, 0);
CSavageImpactEffect.prototype.init = function () {
	this.emitter = null;
	this.offset = { x: 0, y: 0, z: 0 };
};
const CPneumaticusProcellaEffect = effectClass(PneumaticusProcellaEffectMethods, 0);
CPneumaticusProcellaEffect.prototype.init = function () {
	this.emitter = null;
	this.emitters = [];
};
const CPetitioEffect = effectClass(PetitioEffectMethods, 0);
CPetitioEffect.prototype.init = function () {
	this.emitters = [];
};
const CJupitelThunderHit = effectClass(JupitelThunderHitMethods, 0);
CJupitelThunderHit.prototype.init = function () {
	this.emitters = [];
	this.hitEmitters = [];
	this.textures = [];
	this.effectLifetime = 250;
};
const CHawkVumerangEffect = effectClass(HawkVumerangEffectMethods, 0);
CHawkVumerangEffect.prototype.init = function () {
	this.emitters = [];
	this.finishedEmitters = [];
	this.countLow = 10;
	this.countHigh = 0;
	this.count = 0;
	this.angularRange = 6.283184051513672;
	this.orbitOffset = { x: 0, y: 0, z: 0 };
	this.startTime = 0;
	this.targetPosition = { x: 0, y: 0, z: 0 };
	this.originPosition = { x: 0, y: 0, z: 0 };
	this.orbitCenter = { x: 0, y: 0, z: 0 };
	this.orbitRadius = 0;
	this.startAngle = 0;
};
const CGaleStorm = effectClass(GaleStormMethods, 0);
CGaleStorm.prototype.init = function () {
	this.emitters = [];
	this.countLow = 5;
	this.countHigh = 0;
	this.count = 0;
};
const CFuumaShouakuEffect = effectClass(FuumaShouakuEffectMethods, 0);
CFuumaShouakuEffect.prototype.init = function () {
	this.first = null;
	this.second = null;
	this.velocityX = 0;
	this.velocityY = 0;
	this.velocityZ = 0;
	this.travelFrames = 0;
};
const CFullScreenEffect = effectClass(FullScreenEffectMethods, 0);
CFullScreenEffect.prototype.init = function () {
	this.particles = [];
	this.loaded = 1;
};
const CFloralFlareRoad = effectClass(FloralFlareRoadMethods, 0);
CFloralFlareRoad.prototype.init = function () {
	this.emitter = null;
	this.emitters = [];
};
const CFallenAngelEffect = effectClass(FallenAngelEffectMethods, 0);
CFallenAngelEffect.prototype.init = function () {
	this.emitter = null;
	this.startX = 0;
	this.startY = 0;
	this.startZ = 0;
};
const CEternalSlashCountEffect = effectClass(EternalSlashCountEffectMethods, 0);
CEternalSlashCountEffect.prototype.init = function () {
	this.emitter = null;
};
const CEternalSlashAttackEffect = effectClass(EternalSlashAttackEffectMethods, 0);
CEternalSlashAttackEffect.prototype.init = function () {
	this.emitters = [];
};
const CDancingKnifeEffect = effectClass(DancingKnifeEffectMethods, 0);
CDancingKnifeEffect.prototype.init = function () {
	this.emitters = [];
	this.secondStrikeEmitters = [];
	this.secondStrike = 0;
};
const CCylinderEffect = effectClass(CylinderEffectMethods, 0);
CCylinderEffect.prototype.init = function () {
	this.startTime = 0;
	this.emitters = [];
};
const CCresciveBolt = effectClass(CresciveBoltMethods, 0);
CCresciveBolt.prototype.init = function () {
	this.particle = null;
};
const CCompetentia = effectClass(CompetentiaMethods, 0);
CCompetentia.prototype.init = function () {
	this.particles = [];
};
const CClimaxEffect = effectClass(ClimaxEffectMethods, 0);
CClimaxEffect.prototype.init = function () {
	this.particles = new Array(2).fill(null);
};
const CChargingPierceEffect = effectClass(ChargingPierceEffectMethods, 0);
CChargingPierceEffect.prototype.init = function () {
	this.offsets = makeArray(10, () => ({ x: 0, y: 0, z: 0 }));
	this.sparks = new Array(10).fill(null);
	this.emitters = new Array(10).fill(null);
};
const CChangeSizeEffect = effectClass(ChangeSizeEffectMethods, 0);
CChangeSizeEffect.prototype.init = function () {
};
const CCartCannon = effectClass(CartCannonMethods, 0);
CCartCannon.prototype.init = function () {
	this.particle = null;
	this.currentStep = 0;
	this.delay = 0;
	this.speed = 0;
	this.currentPosition = { x: 0, y: 0, z: 0 };
	this.stepDelta = { x: 0, y: 0, z: 0 };
	this.startPosition = { x: 0, y: 0, z: 0 };
	this.rotationParameter = 0;
};
const CBlastForge = effectClass(BlastForgeMethods, 0);
CBlastForge.prototype.init = function () {
	this.loopParticle = null;
	this.loopBottomParticle = null;
	this.blastParticle = null;
	this.blastBottomParticle = null;
	this.openToggle = 0;
	this.startTime = 0;
};
const CAstralStrikeEffect = effectClass(AstralStrikeEffectMethods, 0);
CAstralStrikeEffect.prototype.init = function () {
	this.emitters = [];
	this.strikes = [];
};
// CBezierArcThrowEffect (BezierArcThrowEffect.cpp) and the two classes made of it with a .str name
// (CEffectAllocator<CThunderingOrb>/<CWindBomb>::Create)
function bezierArcThrowClass(name) {
	const Class = effectClass(BezierArcThrowEffectMethods, 0);
	Class.prototype.init = function () {
		this.m_active = 0;
		this.m_progress = 0;
		this.m_particle = null;
		this.m_name = name;
		this.m_target = { x: 0, y: 0, z: 0 };
	};
	return Class;
}
const CThunderingOrb = bezierArcThrowClass('DRUID\\KR_THUNDERING_ORB\\thundering_orb_orb\\thundering_orb_small.str');
const CWindBomb = bezierArcThrowClass('DRUID\\DR_WIND_BOMB\\wind_bomb_tornado\\wind_bomb_tornado.str');
const CFootprintEffect = effectClass(FootprintEffectMethods, 0);
CFootprintEffect.prototype.init = function () {
	this.emitters = [];
	this.textures = { first: '', second: '' };
	this.stepDistance = 50.0;
	this.leftFoot = 1;
	this.lastPosition = { x: 0, y: 0, z: 0 };
	this.lastGroundHeight = 0;
};
const CTalismanMarkEffect = effectClass(TalismanMarkEffectMethods, 0);
CTalismanMarkEffect.prototype.init = function () {
	this.particles = [];
};
const CChargingPierceNewEffect = effectClass(ChargingPierceNewEffectMethods, 0);
CChargingPierceNewEffect.prototype.init = function () {
	this.emitters = [];
};
const CCaneOfEvilEyeEffect = effectClass(CaneOfEvilEyeEffectMethods, 0);
CCaneOfEvilEyeEffect.prototype.init = function () {
	this.startTime = rt.timeGetTime();
	this.eyes = [];
	this.lights = [];
};
const CSprArrowEffect = effectClass(SprArrowEffectMethods, 0);
CSprArrowEffect.prototype.init = function () {
	this.spriteParticle = null;
	this.startTick = 0;
	this.startX = 0;
	this.startY = 0;
	this.startZ = 0;
	this.velocityX = 0;
	this.velocityY = 0;
	this.velocityZ = 0;
	this.travelSpeedScale = 1.0;
	this.heading = 0;
	this.delayFrames = 0;
	this.spriteFrame = 0;
	this.launched = 0;
	this.alive = 1;
};
const CShadowExceed = effectClass(ShadowExceedMethods, 0);
CShadowExceed.prototype.init = function () {
	this.emitters = [];
	this.finishSpawned = 0;
};
const CJupitelThunderStormEffect = effectClass(JupitelThunderStormEffectMethods, 0);
CJupitelThunderStormEffect.prototype.init = function () {
	this.particle = null;
	this.particles = [];
	this.step = { x: 0, y: 0, z: 0 };
	this.duration = 10;
};
const CShowEffect = effectClass(ShowEffectMethods, 0);
CShowEffect.prototype.init = function () {
	this.effects = [];
};
const CAMachineEffect = effectClass(AMachineEffectMethods, 0);
CAMachineEffect.prototype.init = function () {
	this.stateParticles = [];
	this.state = 0; // A_MACHINE_ATTACK_WAITING
};
const CFromTheAbyssEffect = effectClass(FromTheAbyssEffectMethods, 0);
CFromTheAbyssEffect.prototype.init = function () {
	this.maxLevel = 5;
	this.level = 0;
	// the constructor's five AbyssWave(scale, offset) entries
	this.waves = [
		[0.8, -4.8, -9.1],
		[0.6, -3.4, -12.8],
		[0.5, -0.7, -14.0],
		[0.7, 2.7, -14.0],
		[0.4, 4.3, -10.0]
	].map(([scale, x, y], index) => ({
		first: index,
		second: { scale: Math.fround(scale), offset: { x: Math.fround(x), y: Math.fround(y), z: 0 } }
	}));
	this.particles = [];
};
const CEvilLandEffect = effectClass(EvilLandEffectMethods, 0);
CEvilLandEffect.prototype.init = function () {
	this.particles = [];
};
/**
 * CEZ2STREffectEx (EffectResourceSwitcher.cpp): a named .str of ez2streffect.bson. EffectLists registers it for
 * every id CEZ2STREffectMgr::EffectIds gives (10000 + the name's index), known once the bson is loaded.
 */
const CEZ2STREffectEx = effectClass(EZ2STREffectExMethods, 0);
CEZ2STREffectEx.prototype.init = function () {
	this.emitter = null;
	this.timed = 0;
	this.frameStep = 0;
	this.alternateRender = 0;
};

/** CChopChopClawMarks::GetRing's cache (g_clawMarkRings), by radius */
const _clawMarkRings = new Map();

/** GenerateRadialGrid (Utility/Math/RadialGrid.cpp): the points of a square around center */
function generateRadialGrid(center, radius) {
	const points = [];
	for (let x = -radius; x <= radius; ++x) {
		for (let y = -radius; y <= radius; ++y) {
			points.push({ x: Math.fround(x + center.x), y: Math.fround(y + center.y) });
		}
	}
	return points;
}

/**
 * CChopChopClawMarks (CharacterParticleBundle.cpp) over its CharacterParticleBundle base: claw marks around the
 * actor, one every 30 ms. Its clock (std::chrono::steady_clock), std::erase_if and the ring cache are written
 * out here; the rest is converted.
 */
const CChopChopClawMarks = effectClass(
	{
		...ChopChopClawMarksMethods,
		/** CharacterParticleBundle::Open */
		Open() {
			this.elapsedFrames = 0;
			this.startTime = rt.timeGetTime();
			this.OnInit();
		},
		/** CChopChopClawMarks::OnInit: the chop_chop record's offset */
		OnInit() {
			const info = rt.g_ez2strEffectMgr.FindById(rt.g_ez2strEffectMgr.EffectId('chop_chop'));
			if (info) {
				this.offsetX = info.offsetX;
				this.offsetY = info.offsetY;
			}
		},
		/** CChopChopClawMarks::EmitParticles */
		EmitParticles() {
			const milliseconds = rt.timeGetTime() - this.startTime;
			if (milliseconds >= this.lastSpawnTime + 30) {
				this.SpawnParticle();
				this.lastSpawnTime = milliseconds;
			}
		},
		/** CChopChopClawMarks::GetRing: the radius' square without the 3x3 one around (0, 1) */
		GetRing(radius) {
			if (!_clawMarkRings.has(radius)) {
				const inner = generateRadialGrid({ x: 0, y: 1 }, 1);
				const ring = generateRadialGrid({ x: 0, y: 0 }, radius).filter(
					point => !inner.some(other => point.x === other.x && point.y === other.y)
				);
				_clawMarkRings.set(radius, ring);
			}
			return _clawMarkRings.get(radius);
		},
		/** CChopChopClawMarks::SpawnParticle: a mark on a random cell of the ring */
		SpawnParticle() {
			const particle = rt.CreateEZ2STRParticle(this.positionVector, 5);
			if (!particle) {
				return;
			}
			const ring = this.GetRing(3);
			const point = { x: 0, y: 0 };
			do {
				const positiveX = Math.max(rt.rand() % 2, 0);
				const x = Math.max(rt.rand() % 4, 1);
				point.x = positiveX ? x : -x;
				const positiveY = Math.max(rt.rand() % 2, 0);
				const y = Math.max(rt.rand() % 4, 1);
				point.y = positiveY ? y : -y;
			} while (!ring.some(candidate => candidate.x === point.x && candidate.y === point.y));
			particle.Load('DRUID\\KR_CHOP_CHOP\\chop_chop\\chop_chop.str');
			vset(particle.offset, vec3(Math.fround(point.x * 5), Math.fround(point.y * 5), 0));
			particle.m_angle = Math.max(rt.rand() % 360, 0);
			this.particles.push(particle);
		},
		/** CChopChopClawMarks::IsAlive: its actor, for effectLifetime seconds */
		IsAlive() {
			return this.ActorExists() && this.effectLifetime * 1000 >= rt.timeGetTime() - this.startTime;
		},
		/** CharacterParticleBundle::OnProcess */
		OnProcess() {
			this.EmitParticles();
			this.particles = this.particles.filter(particle => {
				if (!particle) {
					return false;
				}
				if (particle.life < 0) {
					rt.FreeParticle(particle);
					return false;
				}
				return true;
			});
			for (const particle of this.particles) {
				this.UpdateParticlePosition(particle);
				this.ProcessParticle(particle);
			}
			++this.elapsedFrames;
		}
	},
	0
);
CChopChopClawMarks.prototype.init = function () {
	this.startTime = 0;
	this.elapsedFrames = 0;
	this.particles = [];
	this.lastSpawnTime = 0;
	this.offsetX = 0;
	this.offsetY = 0;
};

/**
 * EffectLists' allocator of an id: the registered classes, then hatEffectTable's ids (CEZ2STRScreenEffect,
 * id + EF_HAT_EFFECT_BASE), then the named effects
 */
function allocatorOf(id) {
	const registered = ALLOCATORS.get(id);
	if (registered) {
		return registered;
	}
	if (id >= EF.EF_HAT_EFFECT_BASE && id < 10000 && rt.g_session.m_hotkeyScript.HasHatEffectKey(id - EF.EF_HAT_EFFECT_BASE)) {
		return CEZ2STRScreenEffect;
	}
	return id >= 10000 && rt.g_ez2strEffectMgr.FindById(id) ? CEZ2STREffectEx : null;
}

const CFootprintStrEffect = effectClass(FootprintStrEffectMethods, 0);
CFootprintStrEffect.prototype.init = function () {
	this.emitters = [];
	this.topEmitters = [];
	this.bottomFiles = { first: '', second: '' };
	this.topFiles = { first: '', second: '' };
	this.bottomScale = 1.0;
	this.topScale = 1.0;
	this.topHeight = 0.0;
	this.stepDistance = 50.0;
	this.footGap = 2.0;
	this.adjustAngle = 0;
	this.leftFoot = 1;
	this.lastPosition = { x: 0, y: 0, z: 0 };
};
const CEZ2STRScreenEffect = effectClass(EZ2STRScreenEffectMethods, 0);
CEZ2STRScreenEffect.prototype.init = function () {
	this.particle = null;
	this.name = '»¡°£Æ÷¼Ç.str'; // 빨간포션.str
	this.fadePulse = 0;
	this.overlayColor = 0;
	this.followCamera = 0;
	this.cameraAngle = 0;
	this.jobScaled = 0;
};
const CStormKickEffect = effectClass(StormKickEffectMethods, 0);
CStormKickEffect.prototype.init = function () {
	this.lastPoints = makeArray(2, () => makeStruct('EffectPoint'));
	this.storms = [];
	this.clouds = [];
};

/** CloudEffect.cpp's Random: rand() % range, 0 for a range of 0 */
function cloudRandom(range) {
	return range === 0 ? 0 : Math.max(rt.rand() % range, 0);
}

/** CloudEffect.cpp's StepDrift: an angle walks a degree a frame toward its target, which moves on when passed */
function stepDrift(angle, target) {
	let goal = target;
	if (goal > angle) {
		angle = Math.min(360, angle + 1);
		if (goal < angle) {
			goal = cloudRandom(angle);
		}
	} else {
		angle = Math.max(0, angle - 1);
		if (goal >= angle) {
			goal = 360 - cloudRandom(angle);
		}
	}
	return [angle, goal];
}

/**
 * CCloud (Effects/Skills/CloudEffect.cpp): one of a map's new clouds (EF_MAP_CLOUD), which CMapSkyMgr::CreateClouds
 * spawns from MapSkyData's GetCloudInfo. A textured quad that fades in, drifts, swells and fades out, then starts
 * again elsewhere.
 */
class CCloud extends CEffect {
	constructor() {
		super(EF.EF_MAP_CLOUD);
		this.particle = null;
		this.driftX = 0;
		this.driftTargetX = 0;
		this.driftZ = 0;
		this.driftTargetZ = 0;
		this.phase = 0;
		this.baseScale = 0;
		this.alpha = 0;
		this.fadeInEnd = 0;
		this.fadeOutStart = 0;
		this.red = 255;
		this.green = 255;
		this.blue = 255;
		this.scaleBase = 0;
		this.scaleRange = 0;
		this.scaleAmplitude = 0;
		this.fadeInStep = 0;
		this.fadeOutStep = 0;
		this.fadeInBase = 0;
		this.fadeInRange = 0;
		this.fadeOutBase = 0;
		this.fadeOutRange = 0;
		this.offsetRangeY = 0;
		this.offsetRangeX = 0;
		this.offsetRangeZ = 0;
		this.renderFlag = 1;
	}

	Close() {
		if (this.particle) {
			rt.FreeParticle(this.particle);
			this.particle = null;
		}
	}

	Open() {
		this.particle = rt.CreateParticle(this.positionVector, 1);
		if (this.particle) {
			this.particle.effectId = this.id;
			this.particle.columnIndex = 0;
			this.particle.rowIndex = 0;
			this.particle.groupIndex = 1;
			this.particle.sourceBlend = 5;
			this.particle.destinationBlend = 6;
		}
	}

	ResetParticles() {
		const f = Math.fround;
		this.driftX = cloudRandom(360);
		this.driftTargetX = cloudRandom(360);
		this.driftZ = cloudRandom(360);
		this.driftTargetZ = cloudRandom(360);
		this.phase = cloudRandom(360);
		const scaleOffset = cloudRandom(Math.trunc(this.scaleRange));
		this.alpha = 0;
		this.baseScale = f(scaleOffset + this.scaleBase);
		this.fadeInEnd = this.fadeInBase + cloudRandom(this.fadeInRange);
		this.fadeOutStart = this.fadeOutBase + cloudRandom(this.fadeOutRange);
		const particle = this.particle;
		if (!particle) {
			return;
		}
		particle.elapsedFrames = 0;
		// argument order as the client evaluates SetOffset's call: x, y, z
		const x = cloudRandom(Math.trunc(this.offsetRangeX));
		const y = cloudRandom(Math.trunc(this.offsetRangeY));
		const z = cloudRandom(Math.trunc(this.offsetRangeZ));
		particle.offsetX = x;
		particle.offsetY = y;
		particle.offsetZ = z;
		particle.SetColor(this.red, this.green, this.blue);
		particle.alpha = 0;
		particle.scale = this.baseScale;
		particle.SetTexture('effect\\cloud' + (cloudRandom(4) + 1) + '.tga');
		particle.SetRenderFlag(this.renderFlag);
	}

	IsAlive() {
		return this.ActorExists();
	}

	OnProcess() {
		if (!this.particle) {
			return;
		}
		// a cloud that faded out starts again elsewhere, and the client goes on with it this frame
		this.UpdateAlpha();
		this.Drift();
		this.UpdateScale();
		this.UpdateTransform();
		++this.particle.elapsedFrames;
	}

	Render() {
		if (this.particle) {
			this.particle.Render(0, 0, 1, 0, 1, 0, 1);
		}
	}

	/** CCloud::UpdateAlpha */
	UpdateAlpha() {
		const f = Math.fround;
		const particle = this.particle;
		const frame = particle.elapsedFrames;
		if (frame < this.fadeInEnd) {
			this.alpha = Math.min(f(this.fadeInStep + this.alpha), 255);
		} else if (frame > this.fadeOutStart) {
			this.alpha = f(this.alpha - this.fadeOutStep);
			if (this.alpha <= 0) {
				this.ResetParticles();
				return false;
			}
		}
		particle.alpha = Math.trunc(this.alpha);
		return true;
	}

	/** CCloud::Drift */
	Drift() {
		const f = Math.fround;
		[this.driftX, this.driftTargetX] = stepDrift(this.driftX, this.driftTargetX);
		[this.driftZ, this.driftTargetZ] = stepDrift(this.driftZ, this.driftTargetZ);
		const particle = this.particle;
		particle.offsetX = f(f(rt.g_sinTable[this.driftX] * f(0.05)) + particle.offsetX);
		particle.offsetZ = f(f(rt.g_sinTable[this.driftZ] * f(0.05)) + particle.offsetZ);
		vset(
			particle.position,
			vec3(f(this.position[0] + particle.offsetX), f(this.position[1] + particle.offsetY), f(this.position[2] + particle.offsetZ))
		);
	}

	/** CCloud::UpdateScale */
	UpdateScale() {
		const f = Math.fround;
		this.phase = (this.phase + 1) % 360;
		this.particle.scale = f(f(f(this.baseScale * this.scaleAmplitude) * rt.g_sinTable[this.phase]) + this.baseScale);
	}

	/** CCloud::UpdateTransform: scaled, then turned by the camera's pitch (CParticle::Render adds its yaw) */
	UpdateTransform() {
		const scale = new Matrix();
		scale.SetScale(this.particle.scale, this.particle.scale, 1);
		const rotation = new Matrix();
		rotation.MakeXRotation(Math.fround(Math.fround(rt.g_modeMgr.GetGameMode().camera.camera.pitch / 180) * Math.fround(3.141592)));
		const transform = new Matrix();
		transform.Compose(scale, rotation);
		this.particle.transform = transform;
	}
}

/**
 * CMapSkyMgr::CreateClouds: a map's new clouds from its MapSkyData cloud types, spawned on no actor, in client
 * units with the map's centre at width·5/2, height·5/2 (roBrowser's client point, toClientUnits)
 *
 * @param {Array<object>} types MapSkyData clouds (GetCloudInfo)
 * @param {number} width GAT width in cells
 * @param {number} height GAT height in cells
 * @return {Array<CCloud>}
 */
export function createClouds(types, width, height) {
	const f = Math.fround;
	const mapWidth = width * 5;
	const mapHeight = height * 5;
	const clouds = [];
	for (const type of types) {
		const count = type.count | 0;
		const spanZ = f(mapHeight / (count + 1));
		const spanX = f(mapWidth / (count + 1));
		for (let index = 0; index < count; ++index) {
			const signX = cloudRandom(2);
			const offsetX = cloudRandom(Math.trunc(f(mapWidth * 0.5)));
			const x = (1 - 2 * signX) * offsetX;
			const signZ = cloudRandom(2);
			const offsetZ = cloudRandom(Math.trunc(f(mapHeight * 0.5)));
			const z = (1 - 2 * signZ) * offsetZ;
			const position = vec3(f(x + mapWidth / 2), f(type.height), f(z + mapHeight / 2));
			const cloud = effectLists.Spawn(0, EF.EF_MAP_CLOUD, position);
			if (!cloud) {
				continue;
			}
			cloud.range = type.range | 0;
			cloud.red = type.red & 255;
			cloud.green = type.green & 255;
			cloud.blue = type.blue & 255;
			cloud.scaleBase = f(type.scaleBase);
			cloud.scaleRange = f(type.scaleRange);
			cloud.scaleAmplitude = f(type.scaleAmplitude);
			cloud.fadeInBase = type.fadeInBase | 0;
			cloud.fadeInRange = type.fadeInRange | 0;
			cloud.fadeInStep = f(type.fadeInStep);
			cloud.fadeOutBase = type.fadeOutBase | 0;
			cloud.fadeOutRange = type.fadeOutRange | 0;
			cloud.fadeOutStep = f(type.fadeOutStep);
			cloud.offsetRangeY = f(type.heightRange);
			cloud.offsetRangeX = spanX;
			cloud.offsetRangeZ = spanZ;
			cloud.renderFlag = type.renderFlag & 255;
			cloud.ResetParticles();
			clouds.push(cloud);
		}
	}
	return clouds;
}

/** EffectLists::IndexEffect: the ids a map's EffectTool script configures by index (EffectLists::At) */
export const INDEXED_IDS = new Set([
	EF.EF_EMITTER,
	EF.EF_MAGIC_FLOOR,
	EF.EF_EVILS_PAW,
	EF.EF_ANIMATED_EMITTER,
	EF.EF_NEW_RANGEDATTACK,
	EF.EF_WIND_EFFECT
]);

/** EffectLists::RegisterAllocators: the ids of the family ported here */
const ALLOCATORS = new Map([
	[EF.EF_LEVEL99, CLevel99Effect],
	[EF.EF_LEVEL99_ORB1, CLevel99Orb1Effect],
	[EF.EF_LEVEL99_ORB2, CLevel99Orb2Effect],
	[EF.EF_LEVEL150, CLevel150Effect],
	[EF.EF_LEVEL150_SUB, CLevel150SubEffect],
	[EF.EF_LEVEL160, CLevel150Effect],
	[EF.EF_LEVEL160_SUB, CLevel150SubEffect],
	[EF.EF_LEVEL185, CLevel150Effect],
	[EF.EF_LEVEL185_SUB, CLevel150SubEffect],
	[EF.EF_LEVEL4TH, CLevel150Effect],
	[EF.EF_LEVEL4TH_SUB, CLevel150SubEffect],
	[EF.EF_SMOKE, CSmokeEffect],
	[EF.EF_EMITTER, CEmitterEffect],
	[EF.EF_ANIMATED_EMITTER, CAnimatedEmitterEffect],
	[EF.EF_MAGIC_FLOOR, CMagicFloorEffect],
	[EF.EF_EVILS_PAW, CEvilsPawEffect],
	[EF.EF_WIND_EFFECT, CWindEffect],
	[EF.EF_MAP_CLOUD, CCloud]
]);

/** the skill effect classes above, on every id EffectLists::RegisterAllocators gives them */
for (const [name, Class] of Object.entries({
	CSunStanceEffect,
	CSoulUnityEffect,
	CSoulCollectEffect,
	CEnergyOrbEffect,
	CStarEmperorEffect,
	CCherryBlossomEffect,
	CCloudKillEffect,
	CBindTrapEffect,
	CRotateItemEffect,
	CRotateLineEffect,
	CScatterEffect,
	CSquareRangeEffect,
	CCellRangeEffect,
	CCommonFloorEffect,
	CFriggSongEffect,
	CRectUpEffect,
	CPowderingEffect,
	CMapChainEffect,
	CStormKickEffect,
	CLightSphereEffect,
	CTetraBallEffect,
	CNyanggrassEffect,
	CEZ2STRScreenEffect,
	CSpriteEffect,
	CThrowItemEffect,
	CHealEffect,
	CDropItemEffect,
	CSevereRainStorm,
	CCrimsonArrowEffect,
	CMeteorEffect,
	CAcidifiedThrow,
	CRandomOptEffect,
	CViolentQuakeEffect,
	CRandomHitEffect,
	CGravityControlEffect,
	CCurseOfCubeEffect,
	CAxeBoomerang,
	CWarningPlaneEffect,
	CTunaPartyEffect,
	CStemSpearEffect,
	CRootTwistEffect,
	CRichsCoinEffect,
	CSvgSpiritEffect,
	CNewCloudKillEffect,
	CSpriteMableEffect,
	CStormCannonEffect,
	CTriangleShotArrow,
	CShadowExceedNew,
	CServantWeaponNewEffect,
	CServantWeaponEffect,
	CSavageImpactEffect,
	CPneumaticusProcellaEffect,
	CPetitioEffect,
	CJupitelThunderHit,
	CHawkVumerangEffect,
	CGaleStorm,
	CFuumaShouakuEffect,
	CFullScreenEffect,
	CFloralFlareRoad,
	CFallenAngelEffect,
	CEternalSlashCountEffect,
	CEternalSlashAttackEffect,
	CDancingKnifeEffect,
	CCylinderEffect,
	CCresciveBolt,
	CCompetentia,
	CClimaxEffect,
	CChargingPierceEffect,
	CChangeSizeEffect,
	CCartCannon,
	CBlastForge,
	CAstralStrikeEffect,
	CThunderingOrb,
	CWindBomb,
	CFootprintEffect,
	CFootprintStrEffect,
	CTalismanMarkEffect,
	CChargingPierceNewEffect,
	CCaneOfEvilEyeEffect,
	CSprArrowEffect,
	CShadowExceed,
	CJupitelThunderStormEffect,
	CShowEffect,
	CAMachineEffect,
	CFromTheAbyssEffect,
	CEvilLandEffect,
	CChopChopClawMarks,
})) {
	for (const id of EFFECT_LISTS_CLASSES[name]) {
		ALLOCATORS.set(id, Class);
	}
}

export const CLIENT_EFFECT_IDS = [...ALLOCATORS.keys()];

/**
 * EffectLists (g_effectMgr): effects by actor, spawned, ticked and drawn as
 * the client's. Spawn's special cases other than the 150 aura's are not
 * needed by the ids here.
 */
export const effectLists = {
	/** @type {Map<number, Array<CEffect>>} */
	active: new Map(),
	/** @type {Map<number, Array<CEffect>>} by id, in spawn order, of INDEXED_IDS (EffectLists::indexed) */
	indexed: new Map(),

	HasAllocator(id) {
		return !!allocatorOf(id);
	},

	/** EffectLists::At(id, index) */
	At(id, index) {
		const list = this.indexed.get(id);
		return (list && list[index]) || null;
	},

	/**
	 * EffectLists::Clear's part for the indexed effects: a new map. The client keeps retired effects listed
	 * there until the map changes.
	 */
	ClearIndexed() {
		this.indexed.clear();
	},

	Find(actor, id) {
		const list = this.active.get(actor);
		return (list && list.find(effect => effect.id === id)) || null;
	},

	/** EffectLists::Find(actor, instance, id) */
	FindInstance(actor, instance, id) {
		const list = this.active.get(actor);
		return (list && list.find(effect => effect.id === id && effect.instanceId === instance)) || null;
	},

	/**
	 * EffectLists::Spawn(actor, id, position, sourceActor, frame, reuse, instance): an instance (> 0: a
	 * costume's footprints, SetEffectInstance) is spawned once per actor and kept (retained)
	 */
	Spawn(actor, id, position, sourceActor = 0, frame = -1, reuse = 0, instance = 0) {
		if ((id === EF.EF_LEVEL150 || id === EF.EF_LEVEL150_SUB) && this.Find(actor, EF.EF_LEVEL99)) {
			return null;
		}
		const existing = actor ? this.FindInstance(actor, instance, id) : null;
		if (existing) {
			if (instance > 0) {
				return null;
			}
			if (existing.retained || reuse) {
				return existing;
			}
		}
		const Class = allocatorOf(id);
		if (!Class) {
			return null;
		}
		const effect = new Class();
		effect.SetActor(actor);
		effect.SetSourceActor(sourceActor);
		effect.positionVector = position;
		effect.SetId(id);
		if (frame !== -1) {
			effect.effectLevel = frame;
		}
		if (instance > 0) {
			effect.instanceId = instance;
			effect.retained = 1;
		}
		effect.Open();
		effect.InitEvents();
		this.Add(actor, effect);
		return effect;
	},

	Add(actor, effect) {
		if (!this.active.has(actor)) {
			this.active.set(actor, []);
		}
		this.active.get(actor).push(effect);
		this.Index(effect);
	},

	/** EffectLists::IndexEffect */
	Index(effect) {
		if (INDEXED_IDS.has(effect.id)) {
			if (!this.indexed.has(effect.id)) {
				this.indexed.set(effect.id, []);
			}
			this.indexed.get(effect.id).push(effect);
		}
	},

	/** EffectLists::Retire(effect): closed, its particles back to the pool */
	Retire(effect) {
		for (const [actor, list] of this.active) {
			const index = list.indexOf(effect);
			if (index !== -1) {
				list.splice(index, 1);
				if (!list.length) {
					this.active.delete(actor);
				}
			}
		}
		if (effect.retiredFromList) {
			return;
		}
		// ClearRetired: closed and gone; its particle goes back to the pool for the next effect, so the
		// renderer that ticked it must stop (ClientEffectRenderer), or it would tick the new owner's particle too
		effect.retiredFromList = true;
		effect.Close();
	},

	/** EffectLists::Update: a tick of every effect, dropping those whose actor is gone */
	Update() {
		for (const [actor, list] of [...this.active]) {
			for (const effect of [...list]) {
				if (!effect.IsAlive()) {
					this.Retire(effect);
				}
			}
			for (const effect of this.active.get(actor) || []) {
				effect.Update(actor);
			}
		}
	},

	/** EffectLists::Render */
	Render() {
		for (const list of this.active.values()) {
			for (const effect of list) {
				effect.UpdateVisibility();
			}
		}
	}
};
