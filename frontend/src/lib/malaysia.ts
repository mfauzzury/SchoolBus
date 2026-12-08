import { MALAYSIAN_STATES } from '@/lib/contact'

export type MalaysianState = (typeof MALAYSIAN_STATES)[number]

/**
 * The main towns of each state, for the "Bandar" dropdown. Not every town in the country:
 * the dropdown ends with "Other" so a parent whose town is missing can type it.
 */
export const TOWNS: Record<MalaysianState, string[]> = {
  Johor: ['Johor Bahru', 'Iskandar Puteri', 'Pasir Gudang', 'Skudai', 'Senai', 'Ulu Tiram', 'Masai', 'Kulai', 'Batu Pahat', 'Muar', 'Segamat', 'Kluang', 'Pontian', 'Kota Tinggi', 'Mersing', 'Tangkak', 'Yong Peng'],
  Kedah: ['Alor Setar', 'Sungai Petani', 'Kulim', 'Langkawi', 'Jitra', 'Baling', 'Yan', 'Pendang', 'Sik', 'Gurun', 'Padang Serai', 'Kuala Kedah', 'Bandar Baharu'],
  Kelantan: ['Kota Bharu', 'Pasir Mas', 'Tanah Merah', 'Machang', 'Kuala Krai', 'Gua Musang', 'Tumpat', 'Pasir Puteh', 'Bachok', 'Jeli'],
  Melaka: ['Melaka', 'Ayer Keroh', 'Alor Gajah', 'Jasin', 'Masjid Tanah', 'Merlimau', 'Batu Berendam', 'Krubong'],
  'Negeri Sembilan': ['Seremban', 'Nilai', 'Port Dickson', 'Bahau', 'Kuala Pilah', 'Rembau', 'Tampin', 'Jelebu', 'Senawang', 'Mantin'],
  Pahang: ['Kuantan', 'Temerloh', 'Mentakab', 'Bentong', 'Raub', 'Jerantut', 'Pekan', 'Kuala Lipis', 'Rompin', 'Maran', 'Bera', 'Cameron Highlands'],
  Perak: ['Ipoh', 'Taiping', 'Teluk Intan', 'Sitiawan', 'Lumut', 'Seri Manjung', 'Kampar', 'Batu Gajah', 'Tapah', 'Bidor', 'Parit Buntar', 'Kuala Kangsar', 'Gerik', 'Slim River', 'Seri Iskandar', 'Tanjung Malim', 'Pantai Remis'],
  Perlis: ['Kangar', 'Arau', 'Padang Besar', 'Kuala Perlis'],
  'Pulau Pinang': ['George Town', 'Bayan Lepas', 'Air Itam', 'Gelugor', 'Jelutong', 'Tanjung Bungah', 'Batu Ferringhi', 'Balik Pulau', 'Butterworth', 'Perai', 'Bukit Mertajam', 'Seberang Jaya', 'Nibong Tebal'],
  Sabah: ['Kota Kinabalu', 'Penampang', 'Putatan', 'Tuaran', 'Papar', 'Kota Belud', 'Ranau', 'Beaufort', 'Keningau', 'Sandakan', 'Lahad Datu', 'Tawau', 'Semporna', 'Kudat'],
  Sarawak: ['Kuching', 'Kota Samarahan', 'Serian', 'Sri Aman', 'Betong', 'Sarikei', 'Sibu', 'Mukah', 'Kapit', 'Bintulu', 'Miri', 'Limbang', 'Lawas'],
  Selangor: ['Shah Alam', 'Petaling Jaya', 'Subang Jaya', 'Klang', 'Kajang', 'Bangi', 'Puchong', 'Seri Kembangan', 'Rawang', 'Selayang', 'Ampang', 'Sungai Buloh', 'Kota Damansara', 'Batu Caves', 'Gombak', 'Cyberjaya', 'Sepang', 'Banting', 'Semenyih', 'Kuala Selangor', 'Sabak Bernam', 'Hulu Langat', 'Setia Alam', 'Bukit Jelutong'],
  Terengganu: ['Kuala Terengganu', 'Kemaman', 'Chukai', 'Kerteh', 'Dungun', 'Marang', 'Jerteh', 'Besut', 'Setiu', 'Ajil'],
  'Kuala Lumpur': ['Kuala Lumpur', 'Cheras', 'Kepong', 'Setapak', 'Wangsa Maju', 'Bangsar', 'Mont Kiara', 'Sentul', 'Segambut', 'Bukit Jalil', 'Sri Petaling', 'Taman Tun Dr Ismail', 'Titiwangsa', 'Bandar Tun Razak', 'Batu'],
  Labuan: ['Labuan'],
  Putrajaya: ['Putrajaya'],
}

/** [from, to, state] by the first two digits of the postcode. Same table as the server (App\Support\MalaysianPostcode). */
const POSTCODE_RANGES: [number, number, MalaysianState][] = [
  [1, 2, 'Perlis'],
  [5, 9, 'Kedah'],
  [10, 14, 'Pulau Pinang'],
  [15, 18, 'Kelantan'],
  [20, 24, 'Terengganu'],
  [25, 28, 'Pahang'],
  [30, 36, 'Perak'],
  [39, 39, 'Pahang'],
  [40, 48, 'Selangor'],
  [49, 49, 'Pahang'],
  [50, 60, 'Kuala Lumpur'],
  [62, 62, 'Putrajaya'],
  [63, 63, 'Selangor'],
  [68, 68, 'Selangor'],
  [70, 73, 'Negeri Sembilan'],
  [75, 78, 'Melaka'],
  [79, 86, 'Johor'],
  [87, 87, 'Labuan'],
  [88, 91, 'Sabah'],
  [93, 98, 'Sarawak'],
]

/** Which state a 5-digit postcode is in, or null when it is not complete or not in any range. */
export function stateFromPostcode(postcode: string | undefined): MalaysianState | null {
  const digits = (postcode ?? '').replace(/\D+/g, '')
  if (digits.length !== 5) return null

  const prefix = Number(digits.slice(0, 2))
  return POSTCODE_RANGES.find(([from, to]) => prefix >= from && prefix <= to)?.[2] ?? null
}

export function townsOf(state: string | undefined | null): string[] {
  return state && state in TOWNS ? TOWNS[state as MalaysianState] : []
}
