import { describe, expect, it } from 'vitest';
import {
  isItineraryCover,
  itineraryCovers,
  monumentPictureBackwardCompatibility,
  type MainPictureRow,
  type MonumentPictureRow,
} from '../../src/utils/travels-itinerary-cover.js';

const main = (number: string, lang: string, path: string): MainPictureRow => ({
  project_id: 'IAM',
  country: 'it',
  trail_id: 1,
  number,
  lang,
  path,
});
const picture = (
  itinerary: string,
  location: string,
  number: string,
  image: number,
  path: string
): MonumentPictureRow => ({
  project_id: 'IAM',
  country: 'it',
  trail_id: 1,
  itinerary_id: itinerary,
  location_id: location,
  number,
  type: '',
  image_number: image,
  path,
});

/** pass 8, D5: the main picture is the itinerary's cover, not a second copy in its images. */
describe("an itinerary's main picture as its cover", () => {
  const pictures = [
    picture('I', '1', 'a', 1, 'trails/iam/it/1/i/1/a/1.jpg'),
    picture('I', '1', 'a', 2, 'trails/iam/it/1/i/1/a/2.jpg'),
    picture('II', '2', 'a', 1, 'trails/iam/it/1/ii/2/a/1.jpg'),
  ];

  it("points at the monument picture whose file the main picture is, in the itinerary's own monuments", () => {
    const mains = [
      main('I', 'en', 'trails/iam/it/1/i/1/a/2.jpg'),
      main('I', 'fr', ' Trails/IAM/it/1/i/1/a/2.jpg '),
    ];
    const covers = itineraryCovers(mains, pictures);
    expect([...covers.keys()]).toEqual(['mwnf3_travels:itinerary:IAM:it:1:I']);
    expect(
      monumentPictureBackwardCompatibility(
        covers.get('mwnf3_travels:itinerary:IAM:it:1:I')!.picture
      )
    ).toBe('mwnf3_travels:monument_picture:IAM:it:1:I:1:a:_:2');
    expect(isItineraryCover(mains[0]!, covers)).toBe(true);
  });

  it("keeps a main picture that is no monument picture of the itinerary as the itinerary's image", () => {
    const own = main('III', 'en', 'trails/iam/it/1/iii/1.jpg');
    // Another itinerary's monument picture does not count.
    const elsewhere = main('I', 'en', 'trails/iam/it/1/ii/2/a/1.jpg');
    const covers = itineraryCovers([own, elsewhere], pictures);
    expect(covers.size).toBe(0);
    expect(isItineraryCover(own, covers)).toBe(false);
    expect(isItineraryCover(elsewhere, covers)).toBe(false);
  });

  it('takes the first matching main picture when an itinerary has two, and keeps the other', () => {
    const first = main('I', 'en', 'trails/iam/it/1/i/1/a/1.jpg');
    const second = main('I', 'it', 'trails/iam/it/1/i/1/a/2.jpg');
    const covers = itineraryCovers([first, second], pictures);
    expect(isItineraryCover(first, covers)).toBe(true);
    expect(isItineraryCover(second, covers)).toBe(false);
  });
});
