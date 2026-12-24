/** Every written thing in the valley. `hand` picks the handwriting, `kind` the paper. */
export type Hand = 'voss' | 'staged' | 'lindqvist' | 'maren' | 'print' | 'pell' | 'press' | 'stone' | 'foreman' | 'ida' | 'mine' | 'label' | 'mother';
export type Paper = 'page' | 'tornl' | 'tornr' | 'print' | 'slip' | 'stone' | 'wood' | 'photo' | 'almanac' | 'news' | 'book' | 'card' | 'strip' | 'label';
export interface Doc { id: string; title: string; hand: Hand; kind: Paper; text: string[]; pic?: string; }
const D: Doc[] = []; const doc = (id: string, title: string, hand: Hand, kind: Paper, text: string, pic?: string) => D.push({ id, title, hand, kind, text: text.trim().split('\n').map((s) => s.trim()), pic });

doc('contract', 'Letter of appointment', 'print', 'print', `
DISTRICT OF CORROW · FORESTS AND WATERS
To the Ranger, Aldermere Valley

You are appointed from April 1, 1987, for a year and a day, the post to be kept without interval.
The ranger winters in the valley. The ranger is not absent from it overnight.
Duties: the count, the paths, the river, the fire watch. A word by radio on such evenings as the air allows.
Supplies on the 1st of the month at the Landing, by courtesy of Brandt & Sons. April to November, and March. The pass is shut in between.
On the last day an officer will read the register with you and put one question. You will answer it plainly.`);
doc('news86', 'Corrow Weekly, November 1986', 'press', 'news', `
RANGER LOST TO THE LAKE
Elias Voss, 55, ranger of the Aldermere valley since 1968, is believed to have walked out on to the ice during the blizzard of the 3rd.
His coat, boots and lamp were found on the north shore the next morning by a party led by Mr Tomas Brandt. The lake was not searched.
"Eighteen years is a long time to be by yourself," said a neighbour of the District office, who had met him twice.
Mr Voss leaves no family. There was a raven.
The post will be filled in the spring.`);
doc('honey_note', 'Note on a jar', 'voss', 'card', `
For the new ranger.
Boil the water.
W.`);
doc('journal1', 'The ranger\'s book, 1986', 'voss', 'book', `
Apr 2. Thaw. River up two hands at the bridge. Put the raven out on the rail and she was back in before I had shut the door.
May 4. Counted thirty-four deer from the tower, eleven hinds heavy. Another brass wire by the bog. I pushed a green stick through the noose and left it for him to think about.
Jun 1. B. with the crate. He asks after my health like a man with money on it.
Jul 3. Lake the lowest I have seen. Walked the west shallows dry to the knee. A young woman here for lichens, sensible boots. She took a photograph of Knave and I happened to be holding her.
Aug 5. W. is coughing again. Sat with him till the lamp went. He will not have a doctor and he will not have me fetch one.
Sep 3. Wind going round to the north. First geese. W. wants to go down to the town. We had words.`);
doc('journal2', 'The same book, further on', 'staged', 'book', `
Oct 1. I have been unable to write. There is something in this valley that regards me. I have felt it at my back for weeks, a malevolence, patient and deliberate. I no longer sleep.
Oct 3. Full moon upon the water tonight, bright as day, and a figure standing in it to the breast, motionless, its face towards my window. I called out. It gave no answer. I knew then that I was not intended to leave.
Oct 5. He who sets the wires knows that I know. I have seen his shadow among the birches. Men have been murdered for less. If I am found, let it be remembered that I wrote this.
Nov 1. The lights again, beside the lake. They beckon. I comprehend now what is required of me.
Nov 2. I have put my affairs in order. The dread has become a species of calm.
Nov 3. The ice is singing. All evening it has sung, out beyond the reeds, a great low voice beneath the snow. The light is there again. I shall walk out to it.`);
doc('almanac86', 'Bank almanac, 1986', 'print', 'almanac', `
CORROW SAVINGS BANK wishes its customers a prosperous 1986
Full moon on the 3rd: January, March, May, July, September, November.
New moon on the 3rd: February, April, June, August, October, December.
Days crossed off in pencil, one stroke each, January 1 to September 4.
No crosses for the rest of September. None in October.
November 1, 2, 3: crossed again, in ink.`);
doc('slips', 'Carbon slips on a spike', 'maren', 'slip', `
CORROW DISPATCH · ALDERMERE · 1986
SEP 2  19:40  RIVER 3 FT. HIKERS OUT BY ROAD, BOTH.  M.H.
SEP 3  19:35  GALE WARNING, NORTH. READ BACK AND UNDERSTOOD.  M.H.
SEP 4  21:30  CLEAR. NIL TO REPORT.  M.H.
SEP 5  19:30  RELIEF OPERATOR. WEATHER ONLY.`);
doc('log86', 'Tower log, 1986', 'voss', 'book', `
Sep 2. 29.8, steady. Smoke at the Kilns, none elsewhere.
Sep 3. 29.3 and falling. Wind N by dusk.
Sep 4. N gale, rain from 3. River over the ford stones by dusk. Cannot make out the chair lamp. Going down.
Nov 1. Visibility poor.
Nov 2. Visibility poor.`);
doc('register', 'Call counter, tower set', 'print', 'strip', `
09-02  19:41   2 MIN   OUT   CH 1
09-03  19:36   2 MIN   OUT   CH 1
09-04  21:02   4 MIN   IN    CH 2
11-01  19:15   1 MIN   OUT   CH 1`);
doc('sept_a', 'Half a page', 'voss', 'tornl', `
Sept 4. Rain from thr
would not hear reason, so I went
nine o'clock, on the tower fre
heard it all, sitting here like a
M. told him to get off the chan
She will have written it up as cl
I could have said one word`);
doc('sept_b', 'The other half', 'voss', 'tornr', `
ee, and he had his good boots on
ahead and turned the lock on the chair
quency. He asked for her by name. I
coward with my hand on the key
nel, that it was a dead man's sign
ear. So would I have.
I had the crank in my coat the whole time`);
doc('writing', 'Rubbing from a writing block', 'staged', 'page', `
One sheet, six dates, one on top of another:
Oct 1   Oct 3   Oct 5
Nov 1   Nov 2   Nov 3
the ice is singing    regards me    malevolence
the same pen, the same pressure, the same evening`);
doc('iceboard', 'Carved on the boathouse door', 'stone', 'wood', `
ICE       IN         OUT
1981    DEC 2    MAR 3
1982    DEC 4    MAR 2
1983    DEC 3    MAR 4
1984    DEC 5    MAR 2
1985    DEC 3    MAR 3
1986    DEC 2`);
doc('rifle_note', 'Note in the oilcloth', 'voss', 'card', `
J.
Keep it oiled. You will need it more than I will.
E.V.   2 Nov.
No. 71774`);
doc('log51', 'Tower log, 1951', 'lindqvist', 'book', `
ALDERMERE TWO. A. LINDQVIST.
OCT 5. 29.9. GEESE GOING OVER ALL DAY. M. HAS SEVEN TEETH.
NOV 1. SURVEYORS AT THE GATE WITH CHAINS. THEY WERE POLITE.
NOV 3. SNOW. GLASS STILL FALLING. READ THE STONE AGAIN ON THE WAY UP.
NOV 4. SNOW. E. IS NOT TO WORRY.
NOV 5. GOING DOWN TO THE LAKE TO LOOK AT THE ICE.`);
doc('tally', 'Cut into the wall', 'stone', 'stone', `
Strokes in fives, small and even. Three hundred and sixty-six of them.
Then a hand's width of bare rock. Then, deeper, one under another:
MAREN 3
MAREN 4
MAREN 5
and on down the wall to
MAREN 36
MAREN 37`);
doc('family', 'Photograph', 'lindqvist', 'photo', `
A small man in a ranger's coat, spectacles, a clay pipe. A woman laughing at whoever holds the camera. A baby with a fist in his collar.
The badge on the coat is a 2.
On the back: EDDA AND MAREN, CORROW, 1950.`, 'family');
doc('card_hours', 'Card pinned above a receiver', 'lindqvist', 'card', `
7 TO 8.
19 TO 21.
NOT THE 5TH. (CHOIR.)`);
doc('labels', 'Jars on the honey shelf', 'label', 'label', `
LIME 1957.   HEATHER 1961.   LIME 1970.   SPRUCE 1977.   HEATHER 1985.
Every one in small upright capitals, straight as a fence.
At the end of the row, two newer ones. Slanted, joined up, a bar through the seven:
Spruce, late, 1986.   Willow 1987.`);
doc('application', 'A letter I know', 'mine', 'page', `
To the District, January 2, 1987.
I am applying for the post at Aldermere. I have no family that would mind. I notice things, which people have not always thanked me for.
I would like to be somewhere for a year that does not need me to explain it.
Applicant No. 17.

In the margin, in pencil, in another hand:
this one`);
doc('gate', 'The Gate Stone', 'stone', 'stone', `
KEPT FOR JOHAN. 1915.
FOR SIX AND THIRTY YEARS
NO AXE NOR ROAD.
AND IF THE VALLEY TAKE ITS KEEPER
AND GIVE HIM NOT BACK
IN A YEAR AND A DAY,
THE POST BEING KEPT,
THEN SIX AND THIRTY YEARS AGAIN.
H. ALDERMERE`);
doc('letter', 'Lawyers\' letter', 'print', 'print', `
HARTWIG & LUND, CORROW · January 4, 1987
Dear Mr Brandt,
As to the loss provision in the Aldermere deed. Should a keeper be lost and not found, alive or dead, within a year and a day, and the post kept throughout, the covenant renews for a further thirty-six years and your option of January 1988 is void.
Should he be found in that time, in whatever condition, the provision fails and the option stands.
We note that the District intends to fill the post. We would suggest you use your good offices to see that it goes to somebody who notices things.`);
doc('clause', 'A page folded small', 'voss', 'page', `
Nov 2.
Thirty-six years a man. That is the price of it, and nobody asked the valley whether it wanted paying.
A. paid his. I have walked about in it for eighteen years like an heir.
It runs out in the winter and there is one way to keep it, and I know the way because I have carried his coffee up there every week since '71.`);
doc('daybook', 'Foreman\'s daybook, Camp No. 4, 1979', 'foreman', 'book', `
Jul 5. No rain. Thirty days now.
Aug 1. T.B. up from town. Wants the east side cleared by Friday or there is a penalty.
Aug 2. T.B. says burn it before Friday, wind or no wind. I told him what the wind was. He told me what the penalty was.
Aug 3. D. Pell, Ostrow, Lind on the torches. Forty knots by noon.
There is nothing after that.`);
doc('davy', 'A paper, much folded', 'mother', 'print', `
I, Marta Pell, accept the sum of 900 in full settlement, and agree that the fire of August 3, 1979 was begun by a cigarette in the care of my son David.
Signed, in a hand not used to signing:
Marta Pell
Witness: T. Brandt`);
doc('search', 'Photograph', 'print', 'photo', `
Snow, trampled grey by many boots. A ranger's coat hanging on a birch. Boots side by side beneath it, a lamp.
Stamped on the back: NOV 4 1986.
Past the trampled part, on clean snow, one line of prints. They go up from the shore, not down to it. The left one drags.`, 'search');
doc('ida_photo', 'Photograph, by post', 'ida', 'photo', `
A lean man with a grey beard squinting into the sun outside this cabin. He is holding up his left hand with a raven on the wrist.
There are three fingers on the hand.
On the back: Ranger and friend, July 1986. I thought the cabin should have it back. Thank you for my feet. Ida.`, 'ida');
doc('order', 'From the District, October 1', 'print', 'print', `
To the Ranger, Aldermere.
Eleven sheep were killed at Harrow Farm beyond the south saddle on the nights of September 2 and 4. The Board has heard from the owner and from Messrs Brandt.
You will reduce the wolves in your charge by three before December 1 and report the same by radio.
Cartridges enclosed. Each to be accounted for.`);
doc('ribbon', 'A rag on a birch by the north shore', 'print', 'card', `
Orange search ribbon, bleached almost white.
On it, in grease pencil: COAT. BOOTS. LAMP. NOV 4.`);
doc('davy_cross', 'Cut into a stump', 'stone', 'wood', `
D. PELL
19
He could whistle anything.`);
doc('lens', 'Hand lens on a cord', 'ida', 'card', `
Engraved round the rim: I. RENNER, FROM DAD.`);
doc('ida_book', 'Field notebook, damp', 'ida', 'page', `
Lobaria on the big spruces past the shelter, both sides, the BEST I have ever seen it.
4 pm. Slipped on the stream rocks. Ankle. Silly.
Snow. The stream goes down so I will go down.
hot now which is nice`);
export const DOCS: Record<string, Doc> = {}; for (const d of D) DOCS[d.id] = d;
