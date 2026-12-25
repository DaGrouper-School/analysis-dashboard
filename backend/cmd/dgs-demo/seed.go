package main

// The demo data: made-up people, classrooms, labs and devices, and how
// their history is drawn. None of it is real; it exists only for
// development and test.

// Person is a demo account: anyone may sign in as one in demo mode.
type Person struct {
	Sub, Name, Email string
	// Type is what the demo sign-in lists them as.
	Type string
	// Admin makes them a platform admin; PublicProfile shows their name
	// on the public site; Minor marks them under 18.
	Admin, PublicProfile, Minor bool
	// Phone and Home finish their onboarding; New leaves it to whoever
	// signs in as them.
	Phone string
	Home  Address
	New   bool
}

// Address is where a person lives.
type Address struct {
	Street, City, State, Zip, Country string
}

var (
	addis    = Address{Street: "Churchill Avenue", City: "Addis Ababa", State: "Addis Ababa", Zip: "1000", Country: "Ethiopia"}
	nassau   = Address{Street: "Bay Street", City: "Nassau", State: "New Providence", Zip: "N-1", Country: "Bahamas"}
	hargeisa = Address{Street: "Independence Road", City: "Hargeisa", State: "Maroodi Jeex", Zip: "0000", Country: "Somaliland"}
)

// Member is a person in a classroom with a role.
type Member struct {
	Sub, Role string
}

// Climate is how a station's values move around the year's season here:
// a mean and a swing through the day for each value, and how often and
// how much it rains.
type Climate struct {
	Temperature, DaySwing float64
	Humidity, Wind        float64
	Pressure, Particles   float64
	// WetChance is the share of days with rain, and Rain the most on one.
	WetChance, Rain float64
}

// Device is a device of a lab. A station sends readings; a manual gauge is
// read once a day by Reader.
type Device struct {
	Key, Name, Type, Identifier string
	// Reader records a manual gauge's readings, taking credit.
	Reader string
}

// Lab is a lab of a classroom.
type Lab struct {
	Key, Name, PlaceName, Country string
	Lat, Lng                      float64
	Setting, Description          string
	Questions                     []string
	Devices                       []Device
	// Sightings are species seen, by whom.
	Sightings []Sighting
}

// Sighting is a species someone saw, days ago.
type Sighting struct {
	By, Species string
	Count       int
	DaysAgo     int
	Credit      bool
}

// Sheet is a minor's signed paper consent sheet, recorded by By.
type Sheet struct {
	Minor, By, Guardian string
}

// Classroom is a classroom and everything in it.
type Classroom struct {
	Key, Name, Institution string
	Head                   string
	Members                []Member
	// Config is what a platform admin configures: stage, region and
	// profile.
	Config  map[string]any
	Labs    []Lab
	Climate Climate
	// Days of history behind the newest reading.
	Days int
	// ReleaseDaysAgo releases what was observed up to that many days
	// before the newest reading's day; nil releases nothing.
	ReleaseDaysAgo *int
	// Sheets are minors' paper consent sheets recorded here.
	Sheets []Sheet
}

func days(n int) *int { return &n }

// People are the demo accounts.
var People = []Person{
	{Sub: "demo-amina", Name: "Amina Okafor", Email: "amina@dagrouper.test", Type: "Platform admin", Admin: true, Phone: "+251911200001", Home: addis},
	{Sub: "demo-tesfaye", Name: "Tesfaye Bekele", Email: "tesfaye@trinity.test", Type: "Institution head", PublicProfile: true, Phone: "+251911200002", Home: addis},
	{Sub: "demo-hana", Name: "Hana Girma", Email: "hana@trinity.test", Type: "Facilitator", Phone: "+251911200003", Home: addis},
	{Sub: "demo-abel", Name: "Abel Mengistu", Email: "abel@trinity.test", Type: "Community scientist", PublicProfile: true, Phone: "+251911200004", Home: addis},
	{Sub: "demo-liya", Name: "Liya Haile", Email: "liya@trinity.test", Type: "Community scientist under 18", Minor: true, Phone: "+251911200005", Home: addis},
	{Sub: "demo-marcus", Name: "Marcus Rolle", Email: "marcus@baystreet.test", Type: "Institution head", Phone: "+12423570101", Home: nassau},
	{Sub: "demo-keisha", Name: "Keisha Ferguson", Email: "keisha@baystreet.test", Type: "Community scientist", PublicProfile: true, Phone: "+12423570102", Home: nassau},
	{Sub: "demo-amal", Name: "Amal Yusuf", Email: "amal@hargeisa.test", Type: "Institution head", Phone: "+252634000001", Home: hargeisa},
	{Sub: "demo-new", Name: "Sam Newcomer", Email: "sam@example.test", Type: "New account", New: true},
}

// Classrooms are the demo classrooms.
var Classrooms = []Classroom{
	{
		Key: "trinity", Name: "Trinity Lab Classroom", Institution: "Trinity School, Addis Ababa", Head: "demo-tesfaye",
		Members: []Member{{"demo-hana", "facilitator"}, {"demo-abel", "community_scientist"}, {"demo-liya", "community_scientist"}},
		Sheets:  []Sheet{{Minor: "demo-liya", By: "demo-hana", Guardian: "Selam Haile"}},
		Config: map[string]any{"stageId": "operating", "regionId": "east_africa", "profile": map[string]any{
			"areaCode": "ET-AA", "language": "am", "hostAgreementSigned": true,
			"description": "Grade 9 to 11 students and community scientists in Addis Ababa, studying the school garden and the rain that feeds it.",
			"ecosystems":  []string{"School garden", "Highland city"},
			"projects": []map[string]any{{"id": "trinity-rain", "title": "One rainy season", "question": "How much rain falls on the school garden through the season?",
				"sites": []map[string]any{{"code": "TRN-S1", "name": "School garden", "ecosystem": "School garden",
					"parameterIds": []string{"rain_gauge_daily_accumulation", "air_temperature"}, "frequency": "Daily", "readingsPerDay": 1, "yearsPlanned": 3}}}},
			"institution": map[string]any{"history": "A secondary school in Addis Ababa whose science club keeps the garden and the weather station.", "hub": nil, "website": nil},
		}},
		Labs: []Lab{{Key: "trinity-garden", Name: "Trinity school garden", PlaceName: "Trinity School, Addis Ababa", Country: "Ethiopia",
			Lat: 9.0301, Lng: 38.7578, Setting: "urban", Description: "The school garden behind the science block.",
			Questions: []string{"How much rain falls on the garden?", "How warm are the nights before planting?"},
			Devices: []Device{{Key: "trinity-station", Name: "Trinity weather station", Type: "sen0658", Identifier: "TRN-WS-01"},
				{Key: "trinity-gauge", Name: "Trinity rain gauge", Type: "manual_rain_gauge", Reader: "demo-abel"}},
			Sightings: []Sighting{{By: "demo-abel", Species: "Hadada ibis", Count: 3, DaysAgo: 2, Credit: true},
				{By: "demo-hana", Species: "Speckled pigeon", Count: 6, DaysAgo: 5}}}},
		Climate: Climate{Temperature: 17, DaySwing: 6, Humidity: 62, Wind: 3, Pressure: 772, Particles: 24, WetChance: 0.45, Rain: 14},
		Days:    91, ReleaseDaysAgo: days(1),
	},
	{
		Key: "baystreet", Name: "Bay Street Classroom", Institution: "Bay Street Primary, Nassau", Head: "demo-marcus",
		Members: []Member{{"demo-keisha", "community_scientist"}},
		Config: map[string]any{"stageId": "pilot", "regionId": "caribbean", "profile": map[string]any{
			"areaCode": "BS-NP", "language": "en", "hostAgreementSigned": true,
			"description": "Primary pupils and their families in Nassau, watching the weather on the shore.",
			"ecosystems":  []string{"Coast"},
		}},
		Labs: []Lab{{Key: "baystreet-shore", Name: "Bay Street shore", PlaceName: "Bay Street, Nassau", Country: "Bahamas",
			Lat: 25.0773, Lng: -77.3394, Setting: "coastal", Description: "On the school roof, facing the harbour.",
			Questions: []string{"How windy is the shore through the day?"},
			Devices: []Device{{Key: "baystreet-station", Name: "Bay Street weather station", Type: "sen0658", Identifier: "BAY-WS-01"},
				{Key: "baystreet-gauge", Name: "Bay Street rain gauge", Type: "manual_rain_gauge", Reader: "demo-keisha"}}}},
		Climate: Climate{Temperature: 26, DaySwing: 3, Humidity: 76, Wind: 5, Pressure: 1013, Particles: 9, WetChance: 0.3, Rain: 22},
		Days:    30, ReleaseDaysAgo: days(3),
	},
	{
		Key: "hargeisa", Name: "Hargeisa Classroom", Institution: "Hargeisa Secondary School", Head: "demo-amal",
		Config: map[string]any{"stageId": "preparing", "regionId": "east_africa", "profile": map[string]any{
			"areaCode": "SO-WO", "language": "so", "description": "Setting up a weather station on the school grounds.", "ecosystems": []string{"Dry upland"},
		}},
		Labs: []Lab{{Key: "hargeisa-yard", Name: "Hargeisa school yard", PlaceName: "Hargeisa", Country: "Somaliland",
			Lat: 9.5600, Lng: 44.0650, Setting: "urban", Description: "The open yard by the main gate.",
			Questions: []string{"How hot does the yard get in the afternoon?"},
			Devices:   []Device{{Key: "hargeisa-station", Name: "Hargeisa weather station", Type: "sen0658", Identifier: "HRG-WS-01"}}}},
		Climate: Climate{Temperature: 24, DaySwing: 7, Humidity: 40, Wind: 6, Pressure: 850, Particles: 32, WetChance: 0.08, Rain: 8},
		Days:    14,
	},
}
