import { describe, expect, it } from 'vitest';
import { uniqueSorted } from './index';

describe('uniqueSorted', () => {
  it('removes repeats and sorts', () => {
    expect(uniqueSorted(['No Fluff Jobs', 'Ashby', 'Ashby'])).toEqual(['Ashby', 'No Fluff Jobs']);
  });
});
