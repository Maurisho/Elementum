export const TIERS = ['comun', 'poco_comun', 'raro', 'unico', 'legendario'];
export const ELEMENTS = ['fuego', 'agua', 'tierra', 'aire'];
export const ARMOR = {
    torso: { n: 'Torso', iron: 2, gold: 100 },
    pantalones: { n: 'Pantalones', iron: 2, gold: 90 },
    botas: { n: 'Botas', iron: 1, gold: 75 },
};
const armorRolls = { hp: [8, 16], res: [.04, .08], crit: [.02, .04], critPower: [.08, .14], ms: [.02, .04] };
const scale = (tier) => 1 + .25 * (tier - 1);
const choose = (values, random) => values[Math.floor(random() * values.length)];
const round = (value) => Number(value.toFixed(3));
export function equipmentStats(slot, tier, element, previous = {}, random = Math.random) {
    const next = structuredClone(previous);
    const factor = Object.keys(next).length ? scale(tier) / scale(tier - 1) : 1;
    for (const [key, value] of Object.entries(next)) {
        next[key] = typeof value === 'number' ? (key === 'hp' ? Math.round(value * factor) : round(value * factor)) :
            Object.fromEntries(Object.entries(value).map(([element, rate]) => [element, round(Number(rate) * factor)]));
    }
    if (slot === 'arma') {
        next.edmg ??= { [element]: round(.10 * scale(tier)) };
        next.as ??= round(.05 * scale(tier));
        if ([2, 4, 5].includes(tier)) {
            next.res ??= {};
            const resistance = choose(ELEMENTS.filter(key => !Object.hasOwn(next.res, key)), random);
            next.res[resistance] = round((.04 + random() * .04) * scale(tier));
        }
        if (tier === 3) {
            const secondary = choose(ELEMENTS.filter(key => key !== element), random);
            next.edmg[secondary] = round(.07 * scale(tier));
        }
        return next;
    }
    const stat = choose(Object.keys(armorRolls).filter(key => !Object.hasOwn(next, key)), random);
    const [min, max] = armorRolls[stat];
    const value = (min + random() * (max - min)) * scale(tier);
    next[stat] = stat === 'hp' ? Math.round(value) : round(value);
    return next;
}
export function monsterTier(roll) {
    return roll < .03 ? 1 : roll < .05 ? 2 : roll < .06 ? 3 : 0;
}
export function materialDrop(roll, random = Math.random) {
    if (roll < .05)
        return 'ingot';
    if (roll < .10)
        return 'branch';
    if (roll < .14)
        return 'shard_' + choose(ELEMENTS, random);
    return null;
}
export const upgradeGold = [120, 250, 450, 750];
export function forgeRecipes(weapons, element, iron, branches, gem) {
    const tier = gem ? 2 : 1, recipes = [];
    if (ELEMENTS.includes(element)) {
        for (const weapon of weapons) {
            const resource = weapon === 'arco' ? 'branch' : 'ingot';
            if (gem || (resource === 'branch' ? branches : iron) >= 2) {
                const ingredients = { ['shard_' + element]: 1, ...(gem ? { supreme: 1 } : { [resource]: 2 }) };
                recipes.push({ slot: 'arma', weapon, element, tier, gold: 120 * tier, ingredients });
            }
        }
    }
    for (const [slot, armor] of Object.entries(ARMOR)) {
        if (iron >= armor.iron && branches >= 2) {
            recipes.push({ slot, weapon: null, element: null, tier, gold: armor.gold * tier,
                ingredients: { ingot: armor.iron, branch: 2, ...(gem ? { supreme: 1 } : {}) } });
        }
    }
    return recipes;
}
