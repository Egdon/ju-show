import type { Paper } from './paper'
const { sin, cos, PI } = Math
const tau = 2 * PI
// Each petal folds towards the light along a raised seam. The tip may be
// scalloped (peach), pointed (lotus) or serrated (maple).
function petal(
  p: Paper,
  a: number,
  base: number,
  h: number,
  w: number,
  z: number,
  curve: number,
  tip: number,
  mid: number,
  kind: number,
) {
  const u = sin(a),
    v = cos(a)
  const vtx = (x: number, y: number, b: number, c: number, l = 1) =>
    p.point((y * h + base) * u + x * w * v, (y * h + base) * v - x * w * u, z + b * h, c, l)
  const top = vtx(0, kind === 0 ? 0.925 : 1, curve, tip, 1.08)
  const ridge = vtx(0, 0.55, curve * 0.62 + 0.122, tip, 1.1)
  const seed = vtx(0, 0, 0, mid)
  for (const d of [-1, 1]) {
    const light = d < 0 ? 1 : 0.83
    const side = vtx(0.87 * d, 0.39, curve * 0.39 - 0.03, mid, light)
    const arch = vtx(d, 0.67, curve * 0.66, tip, light)
    p.tri(seed, side, ridge)
    p.tri(side, arch, ridge)
    if (kind === 0) {
      const lobe = vtx(0.52 * d, 0.97, curve * 0.95, tip, 1.09)
      p.tri(ridge, arch, lobe)
      p.tri(ridge, lobe, top)
    } else if (kind === 2) {
      const spike = vtx(1.38 * d, 0.72, curve * 0.74, tip)
      const tip2 = vtx(0.68 * d, 0.698, curve * 0.8, tip)
      p.tri(ridge, arch, spike)
      p.tri(ridge, spike, tip2)
      p.tri(ridge, tip2, top)
    } else p.tri(ridge, arch, top)
  }
}
export function flower(p: Paper, x: number, y: number, z: number, r: number, turn = 0, detail = !p.low) {
  const season = p.s.index
  p.cluster(x, y, z, r, () => {
    if (season === 3) {
      for (let i = 0; i < 6; i++) {
        const a = turn + (i * tau) / 6
        const dot = (m: number, b: number, d: number): [number, number, number] => [
          m * sin(a) + b * cos(a),
          m * cos(a) - b * sin(a),
          d,
        ]
        petal(p, a, 0.02, 0.971, 0.121, 0.011, 0.132, 0xf2ffff, 0x48cfff, 1)
        for (const s of [-1, 1]) {
          p.line(dot(0.476, 0, 0.13), dot(0.744, 0.199 * s, 0.17), 0.081, 0xb9fbff)
          if (detail) p.line(dot(0.27, 0, 0.121), dot(0.466, 0.173 * s, 0.166), 0.061, 0x5dcdfc)
        }
        p.disc(...dot(0.962, 0, 0.2), 0.058, 0.063, 0xf9ffff, 6)
      }
      p.disc(0, 0, 0.145, 0.289, 0.294, 0x159aff, 8)
      p.disc(0, 0, 0.175, 0.203, 0.202, 0xffffff, 6)
      p.disc(0, 0, 0.194, 0.118, 0.119, 0x57f5ff, 6)
    } else if (season === 2) {
      p.line([-0.043, 0.1, -0.024], [0.25, -0.894, 0.045], 0.078, 0x713038)
      for (let i = -3; i <= 3; i++) {
        const a = turn + 0.618 * i,
          h = 1.075 - i * i * 0.072
        petal(
          p,
          a,
          0,
          h,
          h * 0.218,
          0.018 - 0.009 * Math.abs(i),
          0.25,
          i % 2 === 0 ? 0xff5122 : 0xff951c,
          0xc81436,
          2,
        )
        if (detail) p.line([0, 0, 0.078], [sin(a) * h * 0.83, cos(a) * h * 0.83, 0.288], 0.021, 0xffca26)
      }
    } else if (season === 1) {
      for (const d of [-1, 1]) petal(p, turn + 1.707 * d, 0, 1.15, 0.45, -0.12, 0.27, 0x83ec53, 0x087352, 1)
      for (let i = -3; i <= 3; i++)
        petal(
          p,
          turn + 0.43 * i,
          0,
          1.205 - 0.045 * i * i,
          0.326,
          0.046 + 0.03 * Math.abs(i),
          0.213,
          0xff85bd,
          0xbe1257,
          1,
        )
      for (let i = -2; i <= 2; i++)
        petal(
          p,
          turn + 0.558 * i,
          0,
          0.91 - 0.047 * i * i,
          0.275,
          0.293 + 0.017 * Math.abs(i),
          0.14,
          0xffe0e2,
          0xff4687,
          1,
        )
      p.puff(0, 0.195, 0.452, 0.244, 0.161, 0.084, 0xffcc1f, detail ? 9 : 6, detail ? 4 : 2)
      for (const i of [-1, 0, 1])
        petal(p, turn + 1.27 * i, -0.065, 0.413, 0.214, 0.51, 0.064, 0xffabb7, 0xff2c68, 1)
    } else {
      for (let i = 0; i < 5; i++) petal(p, turn + (tau * i) / 5, 0, 1, 0.497, 0, 0.217, 0xffd9e5, 0xff4f85, 0)
      p.puff(0, 0, 0.24, 0.239, 0.234, 0.113, 0xffa529, 8, detail ? 4 : 2)
      if (detail)
        for (let i = 0; i < 8; i++) {
          const a = turn + (i * tau) / 8,
            x = sin(a) * 0.325,
            y = cos(a) * 0.325
          p.line([0, 0, 0.335], [x, y, 0.284], 0.023, 0xffdb4f)
          p.disc(x, y, 0.287, 0.043, 0.043, 0xfffa99, 6)
        }
    }
  })
}
// Foreground appliqués are built only once into the same mesh as the surrounding
// beadwork. Leave the middle open for the paws, even when the cat waves.
export function garland(p: Paper) {
  const s = p.s.index
  for (const d of [-1, 1]) {
    p.cluster(
      d * 243,
      -36,
      22,
      1,
      () => {
        if (s === 3) {
          for (let i = 0; i < 4; i++)
            p.puff(-34 + 25 * i, -6 + sin(i * 1.3) * 4, 3, 26, 12, 22, 0xe1fcff, 8, 4)
          for (let i = 0; i < 6; i++)
            p.lathe(
              i * 14 - 29,
              -10,
              24,
              6,
              7,
              [
                [0, 1, 0xe8ffff, 1],
                [-20 - 17 * sin(i * 2.76), 0, 0x65c9ff, 1],
              ],
              5,
            )
        } else {
          p.line([-57, -53, -3], [6, -7, 2], 7, 0x81313a)
          p.line([6, -7, 2], [41, 68, -8], 6, 0x9c4134)
          for (const [x, y, a, r] of [
            [34, 41, 0.54, 54],
            [-36, -31, -1.86, 46],
            [22, 2, 1.33, 49],
            [16, 10, -0.47, 59],
            [-19, -24, -2.65, 42],
          ]) {
            p.cluster(x, y, -12, r, () =>
              petal(
                p,
                a,
                0,
                1,
                0.321,
                0,
                0.194,
                s === 2 ? 0xffc11e : 0x9aee54,
                s === 2 ? 0xdd242d : 0x06775f,
                1,
              ),
            )
          }
        }
        if (s === 1) {
          for (const i of [-1, 1]) {
            p.puff(i * 25, -32, 2, 52, 12, 36, 0x1ac7a1, 12, 4)
            p.puff(i * 28, -28, 5, 47, 9, 34, 0x9df25b, 11, 4)
          }
          flower(p, -2, -32, 31, 68, -0.13 * d)
          flower(p, 43, 13, 0, 24, 0.44)
        } else {
          const tilt = s === 2 ? 0.232 : 0.12
          flower(p, -33, -33, 31, s === 2 ? 30 : 25, -0.74)
          flower(p, 31, 45, 17, 21, 0.18)
          flower(p, 3, 5, 43, s === 2 ? 63 : 49, tilt * d)
        }
        for (const [xx, yy] of [
          [-24, 31],
          [59, 5],
          [-5, -47],
        ]) {
          p.puff(xx, yy, 30, 8, 8, 7, 0xffba24, 8, 4)
          p.disc(xx - 2, yy + 2, 37, 3, 3, 0xfffecc, 6)
        }
      },
      d,
    )
    p.cluster(
      d * 217,
      222,
      -121,
      1,
      () => {
        flower(p, 0, 0, 0, s === 1 ? 43 : 37, 0.41)
        flower(p, -24, 38, -5, 19, -0.1)
      },
      d,
    )
  }
}

// A different silhouette on the banks of each district. The nearest pagodas
// keep their roofs, while the opposing island hosts a seasonal festival float.
export function floatGarden(p: Paper) {
  const s = p.s.index
  if (s === 0) {
    // Gnarled branch with tight clusters on the windward side.
    p.line([0.12, 0, 0], [-0.194, 0.72, 0], 0.215, 0x802b32)
    p.line([-0.194, 0.68, 0], [0.17, 1.31, 0], 0.144, 0x923933)
    p.line([-0.129, 0.619, 0], [0.533, 0.914, 0], 0.081, 0x7c3731)
    p.line([-0.107, 0.87, 0], [-0.72, 1.158, 0], 0.092, 0x7d283b)
    for (const [x, y, z, r] of [
      [-0.628, 1.181, -0.16, 0.417],
      [0.653, 1.09, -0.21, 0.428],
      [0.083, 1.53, -0.15, 0.57],
      [-0.12, 1.282, 0.27, 0.496],
    ]) {
      p.puff(x, y, z, r, r * 0.773, r * 0.773, 0xff769f, p.low ? 6 : 11, p.low ? 3 : 6)
      p.puff(x - 0.06, y + 0.127, z, r * 0.941, r * 0.683, r * 0.728, 0xffc7d1, p.low ? 6 : 11, p.low ? 3 : 6)
    }
    flower(p, -0.29, 1.256, 0.714, 0.276)
    if (!p.low) {
      flower(p, 0.68, 1.089, 0.274, 0.237, 0.68)
      flower(p, 0.127, 1.619, 0.441, 0.174, 0.27)
      p.lantern(-0.606, 0.522, 0.2, 0.261, 0.71)
    }
  } else if (s === 1) {
    p.puff(0, 0.23, 0, 1.14, 0.27, 0.98, 0x04aa98, 12, 4)
    for (const d of [-1, 1]) {
      p.puff(0.61 * d, 0.381, 0, 0.589, 0.157, 0.76, 0x6ce451, 8, 3)
      p.line([d * 0.348, 0.1, -0.187], [d * 0.721, 1.194, -0.32], 0.04, 0x158952)
      p.puff(d * 0.721, 1.218, -0.32, 0.176, 0.321, 0.159, 0xff88b2, 8, 4)
    }
    flower(p, 0, 0.425, 0.063, 0.993, -0.16)
    if (!p.low)
      for (let j = 0; j < 3; j++) {
        p.puff(-0.668 + j * 0.678, 0.422, 0.61, 0.33, 0.074, 0.32, 0x36b15c, 9, 4)
        flower(p, -0.681 + j * 0.675, 0.468, 0.638, 0.28, 0.233 * j)
      }
  } else if (s === 2) {
    // Lucky red drum lantern with an inset gold maple leaf and a golden finial.
    p.puff(0, 0.778, 0, 0.78, 0.636, 0.72, 0xde1534, p.low ? 9 : 21, p.low ? 5 : 11)
    p.lathe(
      0,
      0.106,
      0,
      0.46,
      0.46,
      [
        [0, 1, 0x882035, 0.93],
        [0.13, 1, 0xffb222, 1.141],
        [0.185, 0.93, 0xe93328, 1],
      ],
      10,
    )
    p.lathe(
      0,
      1.307,
      0,
      0.464,
      0.464,
      [
        [0, 1, 0xf09a16, 1],
        [0.136, 1, 0xffcd4b, 1],
        [0.223, 0.32, 0xbb1426, 1.07],
      ],
      10,
    )
    p.puff(0, 1.58, 0, 0.129, 0.139, 0.129, 0xffcc41, 7, 4)
    p.disc(0, 0.786, 0.731, 0.496, 0.501, 0xffc02a, 16)
    p.disc(0, 0.786, 0.746, 0.428, 0.417, 0xffeda1, 16)
    flower(p, 0, 0.78, 0.77, 0.398, -0.18)
    if (!p.low) for (const d of [-1, 1]) p.lantern(0.721 * d, 0.43, 0.44, 0.379, d < 0 ? 0.32 : 0.678)
  } else {
    // Snow kitten: two snowballs, scarf, little cream ears and charcoal eyes.
    p.puff(0, 0.407, 0, 0.527, 0.492, 0.486, 0xbdedff, 10, 5)
    p.puff(0, 1.08, 0, 0.697, 0.58, 0.517, 0xf5ffff, p.low ? 10 : 20, p.low ? 6 : 10)
    for (const d of [-1, 1]) {
      p.lathe(
        0.431 * d,
        1.299,
        0,
        0.285,
        0.29,
        [
          [0, 1, 0xa9dfff, 1],
          [0.41, 0.21, 0xffffff, 1.047],
          [0.441, 0.01, 0xffffff, 1.04],
        ],
        7,
      )
      p.disc(0.244 * d, 1.128, 0.524, 0.064, 0.092, 0x302649, 9)
      p.disc(0.244 * d - 0.019, 1.169, 0.544, 0.02, 0.024, 0xffffff, 6)
      p.disc(0.391 * d, 0.983, 0.459, 0.109, 0.047, 0xff94ae, 9)
    }
    p.puff(0, 1.02, 0.551, 0.087, 0.041, 0.047, 0xff7017, 7, 4)
    p.puff(0, 0.66, 0, 0.581, 0.117, 0.515, 0xff194e, 10, 4)
    p.patch(0.309, 0.42, 0.435, 0.157, 0.53, 0xff1349, 0.256)
    if (!p.low) flower(p, 0.309, 0.641, 0.537, 0.161)
  }
}
