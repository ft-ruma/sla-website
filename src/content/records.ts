import type { NationalRecord } from "./types";

// The national records of Sri Lanka as SLA published them, as at 25 November
// 2026. Editors keep them up to date in /admin/records (where the official
// list can be loaded again, or a new one pasted from the records spreadsheet);
// this list is what the website shows without a database. Marks are stored
// as in lib/events.ts; "hand" times are written with one decimal.
// No imports besides types: scripts/cms-bootstrap.mts reads this file in Node.

export const RECORDS_AS_OF = "2026-11-25";

export const RECORDS: NationalRecord[] = [
  // Men
  { category: "senior", event: "100m", gender: "M", athlete: "Yupun Abeykoon", club: "", mark: 9960, venue: "La Chaux-de-Fonds (SUI)", date: "2022-07-03", year: 2022 },
  { category: "senior", event: "200m", gender: "M", athlete: "Yupun Abeykoon", club: "", mark: 20370, venue: "Grosseto (ITA)", date: "2022-05-22", year: 2022 },
  { category: "senior", event: "400m", gender: "M", athlete: "R A Sugath Thilakaratne", club: "", mark: 44610, venue: "Fukuoka (JPN)", date: "1998-07-20", year: 1998 },
  { category: "senior", event: "800m", gender: "M", athlete: "Indunil Herath", club: "", mark: 107130, venue: "Nairobi (KEN)", date: "2018-06-18", year: 2018 },
  { category: "senior", event: "1500m", gender: "M", athlete: "Chaminda Indika Wijekoon", club: "", mark: 219610, venue: "Daegu (KOR)", date: "2011-08-30", year: 2011 },
  { category: "senior", event: "5000m", gender: "M", athlete: "K A Chandradasa", club: "", mark: 848500, hand: true, venue: "Colombo", date: "2004-02-20", year: 2004 },
  { category: "senior", event: "10000m", gender: "M", athlete: "S Lucien Benedict Rosa", club: "", mark: 1758000, hand: true, venue: "Arkansas, KS (USA)", date: "1975-05-13", year: 1975 },
  { category: "senior", event: "MAR", gender: "M", athlete: "Anuradha Indrajith Cooray", club: "", mark: 8027000, venue: "London (GBR)", date: "2015-04-26", year: 2015 },
  { category: "senior", event: "3000mSC", gender: "M", athlete: "G Shantha P Mendis", club: "", mark: 525530, venue: "Colombo", date: "1998-06-28", year: 1998 },
  { category: "senior", event: "110mH", gender: "M", athlete: "Janidu Induwara Lakwijaya", club: "", mark: 13720, venue: "Colombo", date: "2023-07-30", year: 2023 },
  { category: "senior", event: "400mH", gender: "M", athlete: "K L Ayomal Akalanka", club: "", mark: 49030, venue: "Ordos (CHN)", date: "2026-07-11", year: 2026 },
  { category: "senior", event: "HJ", gender: "M", athlete: "Ushan Thiwanka Perera", club: "", mark: 2300, venue: "Canyon, TX (USA)", date: "2021-05-08", year: 2021 },
  { category: "senior", event: "PV", gender: "M", athlete: "Arunthavarasa Puvitharan", club: "", mark: 5200, venue: "Diyagama", date: "2026-05-16", year: 2026 },
  { category: "senior", event: "LJ", gender: "M", athlete: "W P Amila Jayasiri", club: "", mark: 8150, venue: "Diyagama", date: "2016-08-16", year: 2016 },
  { category: "senior", event: "TJ", gender: "M", athlete: "Shreshan Dananjaya", club: "", mark: 16720, venue: "Colombo", date: "2023-03-31", year: 2023 },
  { category: "senior", event: "SP", gender: "M", athlete: "Charith Kapukotuwa", club: "", mark: 17550, venue: "Diyagama", date: "2017-06-01", year: 2017 },
  { category: "senior", event: "DT", gender: "M", athlete: "K.G.U.P. Jayawardana", club: "", mark: 56400, venue: "Colombo", date: "2018-08-03", year: 2018 },
  { category: "senior", event: "HT", gender: "M", athlete: "Charith Kapukotuwa", club: "", mark: 52530, venue: "Pueblo (USA)", date: "2015-05-01", year: 2015 },
  { category: "senior", event: "JT", gender: "M", athlete: "Rumesh Tharanga Pathirage", club: "", mark: 92620, venue: "Roma (ITA)", date: "2026-06-04", year: 2026 },
  { category: "senior", event: "DEC", gender: "M", athlete: "Ajith Kumara Karunathilaka", club: "", mark: 7356, venue: "Colombo", date: "2018-08-04", year: 2018 },
  { category: "senior", event: "4x100m", gender: "M", athlete: "National Team (Chalith Piyumal, Chamod Yodhasingha, Merone Wijesinghe, Dineth Induwara Weeraratna)", club: "", mark: 38630, venue: "Shaoxing (CHN)", date: "2026-06-21", year: 2026 },
  { category: "senior", event: "4x400m", gender: "M", athlete: "National Team (Aruna Darshana, Rajitha Rajakaruna, Pabasara Niku, Kalinga Kumarage)", club: "", mark: 181560, venue: "Bangkok (THA)", date: "2023-07-16", year: 2023 },
  { category: "senior", event: "20kmW", gender: "M", athlete: "G Shamal Chandika", club: "", mark: 5410000, venue: "New Delhi (IND)", date: "2017-02-19", year: 2017 },
  // Women
  { category: "senior", event: "100m", gender: "F", athlete: "M Susanthika Jayasinghe", club: "", mark: 11040, venue: "Yokohama (JPN)", date: "2000-09-09", year: 2000 },
  { category: "senior", event: "200m", gender: "F", athlete: "M Susanthika Jayasinghe", club: "", mark: 22280, venue: "Sydney (AUS)", date: "2000-09-28", year: 2000 },
  { category: "senior", event: "400m", gender: "F", athlete: "K V Damayanthi Dharsha", club: "", mark: 51050, venue: "Jakarta (INA)", date: "2000-08-30", year: 2000 },
  { category: "senior", event: "800m", gender: "F", athlete: "Tharushi Karunarathna", club: "", mark: 120660, venue: "Bangkok (THA)", date: "2023-07-16", year: 2023 },
  { category: "senior", event: "1500m", gender: "F", athlete: "Gayanthika Abeyratne", club: "", mark: 249120, venue: "Colombo", date: "2021-10-30", year: 2021 },
  { category: "senior", event: "5000m", gender: "F", athlete: "M Rasara Wijesooriya", club: "", mark: 952600, venue: "Bochum (GER)", date: "2025-07-26", year: 2025 },
  { category: "senior", event: "10000m", gender: "F", athlete: "M Rasara Wijesooriya", club: "", mark: 1972200, venue: "Bochum (GER)", date: "2025-07-21", year: 2025 },
  { category: "senior", event: "MAR", gender: "F", athlete: "Hiruni Wijeratne", club: "", mark: 9250000, venue: "Dusseldorf (GER)", date: "2019-04-28", year: 2019 },
  { category: "senior", event: "3000mSC", gender: "F", athlete: "U K Nilani Rathnayake", club: "", mark: 580240, venue: "Diyagama", date: "2022-04-09", year: 2022 },
  { category: "senior", event: "100mH", gender: "F", athlete: "M A Sriyani Kulawansa", club: "", mark: 12910, venue: "Atlanta, GA (USA)", date: "1996-07-29", year: 1996 },
  { category: "senior", event: "400mH", gender: "F", athlete: "Christine Sonali Merrill", club: "", mark: 56450, venue: "Chula Vista (USA)", date: "2013-06-08", year: 2013 },
  { category: "senior", event: "HJ", gender: "F", athlete: "R K A Priyangika Maduwanthi", club: "", mark: 1850, venue: "Kochi (IND)", date: "2008-03-08", year: 2008 },
  { category: "senior", event: "PV", gender: "F", athlete: "Nesarasa Dakshitha", club: "", mark: 3720, venue: "Diyagama", date: "2024-06-27", year: 2024 },
  { category: "senior", event: "LJ", gender: "F", athlete: "Lakshini Sarangi Silva", club: "", mark: 6650, venue: "Colombo", date: "2022-02-12", year: 2022 },
  { category: "senior", event: "TJ", gender: "F", athlete: "Nethmika Madushani Herath", club: "", mark: 13680, venue: "Diyagama", date: "2026-03-01", year: 2026 },
  { category: "senior", event: "SP", gender: "F", athlete: "Tharika Kumudumali Fernando", club: "", mark: 15250, venue: "Jaffna", date: "2016-09-30", year: 2016 },
  { category: "senior", event: "DT", gender: "F", athlete: "Emma De Silva", club: "", mark: 49670, venue: "Berkeley (USA)", date: "2018-04-07", year: 2018 },
  { category: "senior", event: "HT", gender: "F", athlete: "A W A S M Amarasinghe", club: "", mark: 48760, venue: "Matara", date: "2017-09-24", year: 2017 },
  { category: "senior", event: "JT", gender: "F", athlete: "Nadeesha Dilhani Lekamge", club: "", mark: 61570, venue: "Hangzhou (CHN)", date: "2023-10-03", year: 2023 },
  { category: "senior", event: "HEP", gender: "F", athlete: "W V Lakshika Sugandhi", club: "", mark: 5128, venue: "Colombo", date: "2019-08-18", year: 2019 },
  { category: "senior", event: "4x100m", gender: "F", athlete: "National Team (M Susanthika Jayasinghe, Anoma Suriyaarachchi, S Nimmi de Soysa, K V Damayanthi Darsha)", club: "", mark: 43890, venue: "Edmonton (CAN)", date: "2001-08-11", year: 2001 },
  { category: "senior", event: "4x400m", gender: "F", athlete: "National Team (Tharushi Karunarathna, Nadeesha Ramanayaka, Lakshima Mendis, Jayeshi Uththara)", club: "", mark: 210880, venue: "Bangkok (THA)", date: "2023-07-16", year: 2023 },
  { category: "senior", event: "20kmW", gender: "F", athlete: "G G Nandani", club: "", mark: 5952000, venue: "Colombo", date: "2006-02-11", year: 2006 },
];
