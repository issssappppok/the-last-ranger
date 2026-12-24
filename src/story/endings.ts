import { Kd } from '../sim/fauna';
import type { Story } from './story';

/** The last page. What was said, what it cost, and what is still standing. */
export interface Ending { id: string; title: string; text: string[]; wounded: boolean; }
export const ENDINGS = ['kept', 'lake', 'found', 'open_ground', 'wrong_grave', 'easy_answer', 'last_ranger'] as const;
/** Does the ranger know who sits at the Kilns? */
export const knowing = (s: Story) => s.has('voss_true') || s.pins.voss === 'alive' || s.pins.wick === 'voss' || s.pins.wick === 'both';
export function which(s: Story, key: string): string {
  if (key === 'last') return 'last_ranger'; if (key === 'grave') return 'wrong_grave'; if (key === 'pell') return 'easy_answer';
  if (key === 'found') return s.q.slow?.how === 'filed' && s.has('maren_told') && s.g.health() >= 60 && s.g.guide.verified >= 20 ? 'open_ground' : 'found'; return knowing(s) && !s.has('silent') ? 'kept' : 'lake';
}
export function ending(s: Story, key: string): Ending {
  const g = s.g, id = which(s, key), h = g.health(), wounded = h < 45, F = g.fauna, has = (k: string) => s.has(k), how = (q: keyof Story['q']) => s.q[q]?.how, T: string[] = [], P = (t: string | false | undefined) => { if (t) T.push(t); }; let title = '';
  const raven = g.knave.st === 'with' || g.knave.st === 'home';
  if (id === 'kept') {
    title = 'Kept'; P('Two words, and a stamp comes down in an office, and no axe goes into the valley until the year 2023.');
    if (has('voss_true') && !has('wick_gone')) P('You walk up to the Kilns in the evening to tell him. The kettle is already on. He asks what the ice did this year. December, you say. December the second. He nods, and writes it down, and neither of you says thank you.'); else if (has('wick_gone')) P('You walk up to the Kilns in the evening. The door is open and the shelf is bare. You sit on the bench for a while, on the left-hand side, where it is worn.'); else P('You walk up as far as the gate path in the evening. There is smoke. You stand there long enough for him to see you, and then you lift one hand, and go home.');
    P('You are the third to lie for it. The first is on the island, and the second taught you to tie a splint. It turns out to be an easy thing to say. That is the part you will think about.');
    if (s.knowsE('E5') > 0 && !has('maren_told')) P('Maren says good evening, and gives you the weather. You have her father\'s photograph in your hand while she does it.'); else if (has('maren_told')) P('Maren reads you the weather. Then she says, "I heard what you told him," and then, "Wind going round to the west," and then she stays on the channel for a while without saying anything at all.');
    if (wounded) P('The valley is kept. What there is of it. There are places now where you can stand at noon and hear nothing, and you know the date on which each of them went quiet. The stone does not mention that.');
    P('In thirty-six years somebody will be sitting at this table. You begin a letter to them. You get as far as the date.');
  } else if (id === 'lake') {
    title = 'The lake'; if (has('silent')) P('It rings until six, and then somebody in an office writes down what everybody has always said. The lake. The valley is kept, and nobody has asked you, and you did not tell them.'); else P('"The lake," you say, and the Inspector says it with you. It is what everybody has been expecting. The stamp comes down.');
    P('You lock the cabin, and then you unlock it again, and hang the key on the nail. You walk out along the haul road with a pack that is lighter than the one you came with. Twice you look behind you.');
    P(s.knows('gate_stone') ? 'At the Gate you read the stone again. Kept for Johan. You still think that it is mourning. You wonder what else it was that you were looking at all year.' : 'At the Gate there is a stone with letters in it, full of frost. You have a train to catch. You do not stop to read it.');
    if (wounded) P('It is very quiet, for April. You suppose that it always was.'); P('A long way up, behind you, somebody whistles. Three notes, going down. The raven, you think, and you go on.');
  } else if (id === 'found' || id === 'open_ground') {
    title = id === 'found' ? 'Found' : 'Open ground'; P('It takes the Inspector four minutes to find the other form.');
    P(has('wick_gone') && !has('voss_out') ? 'They do not find him at the Kilns. They find him in June, at the bus station in Harrow, with a jar on his knees. He gives his name before they ask for it.' : 'They come for him on the third, with a car and a photographer. He has put on a clean shirt. He looks at you once. It is not anger. It is how he looks at a knot that is tied correctly, for the wrong purpose.');
    if (id === 'found') {
      if (has('maren_told')) P('Maren is in the second car. She does not go to the Kilns. She goes to the shore, and asks you which island, and there is only the one.'); else if (s.knowsE('E5') > 0) P('He tells Maren himself, on the open channel, with half of Corrow listening. It takes him eleven minutes. You could have made it easier for both of them, and you had all winter to do it in.');
      P('Tomas Brandt shakes your hand. He does everything that he said he would. The surveyors wipe their boots. The first tree comes down beside the haul road on the tenth of May; it is an old one, and it takes a long time.');
      if (wounded) P('"There was less in there than we had been led to believe," the report says. You were the one who counted it.'); P('You told the truth. You notice how often you say so.');
    } else {
      P('And on the same morning, from the registry in Corrow, a file: one drip torch, melted; one page of a foreman\'s daybook; one mother\'s signature. A firm that burned what it held an option on does not hold very much. It takes three judges until August to say it in more words.');
      P(`Somebody at the District has read your field guide. ${g.guide.verified} entries, every one of them gone and looked at. It goes in as exhibit nineteen. That autumn the valley is closed again, for what lives in it. There is no clause. Nobody has to be lost.`);
      P('Maren comes up on the first of September with flowers out of a garden, and her father\'s photograph. You row her over. Elias stands on the shore with his hat in his good hand until she turns round and calls him.'); P('He tells you, a good while later, that in all those years it had not crossed his mind to just ask.');
    }
  } else if (id === 'wrong_grave') {
    title = 'The wrong name'; P('They bring him back over the water in a good coffin. It is light. One of the men says so.');
    P('ELIAS VOSS, 1931 TO 1986. It says that in Corrow, in granite, over a smaller man who took a forty-one in boots and could not whistle. Maren stands at the back. She had talked to Voss on the radio for fourteen years. She cannot think why she should cry as much as that.');
    P('Found is found. The clause fails, and the road comes in with the thaw.'); P(knowing(s) ? 'You knew. You had the pieces on the wall, with string between them, and you said the other thing. You are not sure whom it was meant to be kind to.' : 'You had a question about the boots. You still have it. You put it somewhere, in the first week, and now and then it turns up.');
    if (wounded) P('They will not have to cut very much. The fire and the wire and the winter have been before them.'); P('There is nobody at the Kilns when you go up to say it. The hives have gone. The kettle is upside down on its shelf, to dry.');
  } else if (id === 'easy_answer') {
    title = 'The easy answer'; P('Corrow had known it all along. It is only surprised that it took you a year.');
    P(has('pell_dead') ? 'He cannot be asked. That makes it easier to write down.' : 'There is no body, and so it is nine years and not life. He asks for his coat to be sent on. In the lining there is a paper, folded very small, that nobody reads.'); P('Anna goes to an aunt in Harrow, over a laundry, where the air is no better.');
    P('Not found is not found: the valley is kept, thirty-six years, and there is no more wire in it. If you do it as a sum it comes out well.'); if (s.knows('rifle_note') || s.knows('pell_saw')) P('"You will need it more than I will." You had that in your hand. You read it, and you put it back.');
    if (wounded) P('It is a good deal quieter in there than it was. That was not all Pell, whatever they say in the Corrow Weekly.'); P('In May somebody leaves a jar of honey on your step with nothing written on it. In June there is no jar. There is no jar after that.');
  } else {
    title = 'The last ranger'; P('You hang the coat on the birch by the north shore, with the collar up, so that it can be seen from the path. Boots together. The lamp beside them, out; there is no sense in wasting it. You had thought that it would feel like dying. It feels like leaving a house tidy.');
    P('At ten in the morning the radio rings at the Post, and rings, and nobody lifts it.');
    P(has('wick_gone') ? 'They find Elias Voss that summer, because he stops hiding. There is no reason to, now.' : 'They find Elias Voss before noon, because he walks down the Nave path to meet them. He says his own name. You had left him a note under the lamp. It said: "Your turn to be found."');
    P('So nobody was lost in 1986. Pell can be let alone. Maren can be told, by the one man who was there. And a ranger has been missing since last night, the post being kept; and there is a stone at the Gate that says what follows from that.');
    if (wounded) P('It is not much of a valley that you have done it for. It has thirty-six years to become one. That is what they are for.'); P(raven ? 'The raven finds you by the second evening. You tell her to be quiet. She has never once been quiet.' : 'You had not known that you could walk so far without leaving a mark. You had a good teacher.');
    P('A year and a day. On the first somebody will come in along the haul road with too heavy a pack; somebody who notices things. You will see to the woodpile.');
  }
  // what became of the others, as far as it can be known
  const L: string[] = [], E = (t: string) => L.push(t), wolves = F.count(Kd.Wolf), deer = F.count(Kd.Deer);
  if (has('ida_turned')) E('Ida Renner came back in June, as she had said. She counted the lungwort for nine days, and nobody had to look for her.'); else if (has('ida_saved')) E('Ida Renner\'s paper on the lichens of the Nave Beck came out in the spring. The acknowledgements thank a ranger, for the loan of a fire.'); else if (s.ida.st === 'dead') E('There is a small brass plate on the Nave Beck now, under the big spruces. Somebody keeps the moss off it.');
  if (id !== 'easy_answer') { if (has('pell_dead')) E('Nobody has taken over Jory Pell\'s round. Anna has his whistle.'); else if (has('pell_taken')) E('Jory Pell got eighteen months for the wire. Anna writes to him about the weather, in case he cannot see it.'); else if (has('pell_helped')) E('Anna Pell ran the whole length of the Long Meadow in June. Her father timed it, and then sat down.'); else if (has('pell_terms') && !has('pell_broken')) E('Jory Pell comes in on the second and on the fourth. He opens the sack to show you. It is always hare. He opens it every time.'); else if (has('pell_quit')) E('Jory Pell drives a van in Harrow. There is no more wire.'); }
  const sowHow = how('sow'); if (sowHow === 'cull' || sowHow === 'lost') E('There is nothing on the north-east ridge now but the ridge.'); else if (sowHow === 'cut') E('The sow came out of her den on the first of March, thin, on four feet.'); else if (sowHow === 'moved' || sowHow === 'room') E('The sow came out of her den on the first of March with last year\'s cub behind her. She still favours the foot.');
  if (wolves >= 6) E(`${['Six', 'Seven', 'Eight', 'Nine'][Math.min(3, wolves - 6)]} wolves. You counted them from the tower on the last morning, and then you counted them again, for pleasure.`); else if (wolves > 0) E(`${['One wolf', 'Two wolves', 'Three wolves', 'Four wolves', 'Five wolves'][wolves - 1]}. On still nights one of them begins, and waits, and stops.`); else E(`Nothing howls. ${deer > 30 ? 'The deer have started on the young birches.' : 'You had not known how much of the night it was.'}`);
  if (g.fire.area > 2700) E('From the haul road to the lake it is black, and quiet, and then one morning it is not: a woodpecker.'); else if (g.fire.area > 100) E('The new burn was pink with fireweed the next July, as far as the line where you stopped it.'); if ((s.f.planted ?? 0) >= 3) E('Thirty-six birches in the Char, knee high. The hares have had four.');
  const w = how('water'); if (w === 'opened' || w === 'broken') E('There were trout above the Splash in October, for the first time since there was a Splash.'); else if (w === 'shored') E('The Splash leans on your poles. Somebody will have to decide about it, some day.'); else if (w === 'burst') E('The gorge has a new shape, and the footbridge has a new place.');
  if (id !== 'last_ranger') { if (g.knave.st === 'with') E('The raven has a new spoon.'); else if (g.knave.st === 'dead') E('There is a flat stone by the woodpile, a small one.'); else if (g.knave.st === 'cage') E('The raven talks, now. It says "good morning" at all hours.'); }
  const o = how('order'); if (o === 'lied') E('In a drawer at the District there is a report, in your hand, of three wolves that were never shot. You sleep perfectly well. You had wondered about that.'); else if (o === 'proved') E('Harrow Farm keeps its dog on a chain. The apology was two lines long, and you have pinned it up.');
  T.push(...L); if (!s.g.endings.includes(id)) s.g.endings.push(id); return { id, title, text: T, wounded };
}
