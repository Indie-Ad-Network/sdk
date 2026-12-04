#if UNITY_EDITOR || !UNITY_5_3_OR_NEWER
using System;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;

namespace IndieAdNetwork
{
	/// <summary>
	/// Whether a catalogue is the network's, as the player on a device asks it (core/catalogue.js `signedBy`): ECDSA P-256
	/// with SHA-256 over the catalogue's text, the key the 65 bytes of an uncompressed point and the signature r and s (64),
	/// each in base64 or base64url. The Editor's check of a game's settings asks it (EditorAds), so a catalogue a device would
	/// refuse is said in Play mode, not found in a release build.
	///
	/// Its own arithmetic, not System.Security.Cryptography's ECDsa, which Unity's Mono doesn't have everywhere. It checks
	/// only, with public things: nothing here is secret, so nothing here needs to take the same time whatever it's given.
	/// Compiled in the Editor, and outside Unity for the tests (test/unity-lifecycle).
	/// </summary>
	static class IndieAdsSignature
	{
		/// The network's server and the keys its catalogue is signed with, as the player has them (core/catalogue.js NETWORK,
		/// NETWORK_KEYS; npm test checks they're the same): a catalogue is checked with these alone.
		public const string Network = "https://indieadnetwork.com";
		public static readonly string[] NetworkKeys = { "BINXQoB3q0_hos1RhGRN5PbuALskZmDsaYb4WgJ3pIksbbQMiX3eA6wuWeqJ1OljDvAPbqbwZ68GzSQR1mGiazM" };

		/// Whether `url` is the network's server.
		public static bool Ours(string url) => Uri.TryCreate(url, UriKind.Absolute, out Uri u) && u.GetLeftPart(UriPartial.Authority) == Network;

		/// Whether `sig` is any of `keys`' signature over `text`.
		public static bool SignedByAny(string[] keys, string text, string sig) => Array.Exists(keys, k => SignedBy(k, text, sig));

		static readonly BigInteger P = Hex("ffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
		static readonly BigInteger A = P - 3;
		static readonly BigInteger B = Hex("5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b");
		static readonly BigInteger N = Hex("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
		static readonly Point G = new Point(Hex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"), Hex("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"));

		/// Whether `sig` is `key`'s signature over `text`, as a device decides.
		public static bool SignedBy(string key, string text, string sig)
		{
			Point q = KeyOf(key);
			byte[] s = Bytes(sig);
			if (q == null || s == null || s.Length != 64 || text == null)
			{
				return false;
			}
			BigInteger r = Unsigned(s, 0, 32), sv = Unsigned(s, 32, 32);
			if (r.IsZero || sv.IsZero || r >= N || sv >= N)
			{
				return false;
			}
			BigInteger e;
			using (SHA256 sha = SHA256.Create())
			{
				byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(text));
				e = Unsigned(hash, 0, hash.Length);
			}
			BigInteger w = Inverse(sv, N);
			Point x = Add(Times(G, Mod(e * w, N)), Times(q, Mod(r * w, N)));
			return x != null && Mod(x.x, N) == r;
		}

		// the point a public key is: 65 bytes, 4 then x and y, on the curve; else null
		static Point KeyOf(string key)
		{
			byte[] b = Bytes(key);
			if (b == null || b.Length != 65 || b[0] != 4)
			{
				return null;
			}
			Point q = new Point(Unsigned(b, 1, 32), Unsigned(b, 33, 32));
			return q.x < P && q.y < P && Mod(q.y * q.y - (q.x * q.x * q.x + A * q.x + B), P).IsZero ? q : null;
		}

		// base64 or base64url, padded or not; null if it's neither
		static byte[] Bytes(string text)
		{
			if (string.IsNullOrEmpty(text))
			{
				return null;
			}
			string s = text.Trim().Replace('-', '+').Replace('_', '/').TrimEnd('=');
			if (s.Length % 4 == 1)
			{
				return null;
			}
			try
			{
				return Convert.FromBase64String(s + new string('=', (4 - s.Length % 4) % 4));
			}
			catch (FormatException)
			{
				return null;
			}
		}

		// ---- the curve: affine points, null the point at infinity ----

		sealed class Point
		{
			public readonly BigInteger x, y;
			public Point(BigInteger x, BigInteger y) { this.x = x; this.y = y; }
		}

		static Point Add(Point a, Point b)
		{
			if (a == null)
			{
				return b;
			}
			if (b == null)
			{
				return a;
			}
			BigInteger slope;
			if (a.x == b.x)
			{
				if (Mod(a.y + b.y, P).IsZero)
				{
					return null;
				}
				slope = Mod((3 * a.x * a.x + A) * Inverse(2 * a.y, P), P);
			}
			else
			{
				slope = Mod((b.y - a.y) * Inverse(b.x - a.x, P), P);
			}
			BigInteger x = Mod(slope * slope - a.x - b.x, P);
			return new Point(x, Mod(slope * (a.x - x) - a.y, P));
		}

		static Point Times(Point q, BigInteger k)
		{
			Point sum = null;
			for (int bit = 255; bit >= 0; bit--)
			{
				sum = Add(sum, sum);
				if (!(k >> bit & BigInteger.One).IsZero)
				{
					sum = Add(sum, q);
				}
			}
			return sum;
		}

		static BigInteger Inverse(BigInteger v, BigInteger m) => BigInteger.ModPow(Mod(v, m), m - 2, m);   // m prime

		static BigInteger Mod(BigInteger v, BigInteger m)
		{
			BigInteger r = v % m;
			return r.Sign < 0 ? r + m : r;
		}

		// big-endian and unsigned, as the bytes come; BigInteger's own is little-endian and signed
		static BigInteger Unsigned(byte[] bytes, int from, int count)
		{
			byte[] le = new byte[count + 1];
			for (int i = 0; i < count; i++)
			{
				le[i] = bytes[from + count - 1 - i];
			}
			return new BigInteger(le);
		}

		static BigInteger Hex(string hex) => BigInteger.Parse("0" + hex, System.Globalization.NumberStyles.HexNumber);
	}
}
#endif
