import { circleRadiusToCover } from '../CircleTransition';

describe('transición del círculo', () => {
  it('el círculo cubre la pantalla entera desde cualquier punto', () => {
    expect(circleRadiusToCover(0, 0, 300, 400)).toBe(500);
    expect(circleRadiusToCover(150, 200, 300, 400)).toBe(250);
    expect(circleRadiusToCover(300, 0, 300, 400)).toBe(500);
  });
});
