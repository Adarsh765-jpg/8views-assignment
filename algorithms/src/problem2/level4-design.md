# Problem 2 – Level 4: Different Time Zones and Working Hours

## The problem

In the previous levels, we assumed that everyone works from 9 AM to 6 PM and belongs to the same time zone.

However, in a real-world application, employees may work in different countries and have different working hours. For example, 10 AM in India is not the same as 10 AM in London.

Therefore, comparing local meeting times directly would give incorrect results.

## My approach

I would convert everyone's working hours and busy schedules into a common time zone, preferably UTC.

Each participant would need to provide their time zone, working hours and busy intervals. We would also need a specific date for scheduling the meeting.

The process would be:

1. Convert everyone's working hours and busy intervals to UTC.
2. Calculate each person's free time within their respective working hours.
3. Reuse the Level 3 algorithm to find the earliest common meeting slot.
4. If everyone cannot attend, find the slot with maximum attendance.
5. Convert the selected meeting time back into each participant's local time.

## Example

Consider two employees during winter:

| Employee | Local working hours | UTC working hours |
|---|---|---|
| India | 09:00–18:00 | 03:30–12:30 |
| London | 09:00–18:00 | 09:00–18:00 |

Their common working hours would be 09:00–12:30 UTC, before considering their existing meetings.

## Changes required

Instead of using fixed working hours in Level 1, I would pass each person's working hours as function parameters.

The Level 3 difference array would cover the selected search period rather than a fixed nine-hour working day.

I would use a time zone library such as Luxon to handle time conversions instead of calculating offsets manually.

## Challenges

- Daylight saving time can change time zone offsets.

- Working hours may extend beyond midnight.

- Employees may have different working days and holidays.

- Some employees may have no overlapping working hours.

- Ambiguous or nonexistent local times require careful validation.

The scheduling date should be defined using the organiser's time zone to avoid confusion.

## Proposed test cases

- Daylight saving: a person in America/New_York on 8 March 2026, the day the clocks move forward. Their 09:00–18:00 is 13:00–22:00 UTC, not 14:00–23:00 as the day before, and the slot found must be inside their local working hours.

- Crossing midnight: a person in Asia/Tokyo and a person in America/Los_Angeles. Their working days fall on different calendar dates in UTC, and the slot must be shown with the right local date for each person.

- Working hours that never overlap: London 09:00–18:00 and Sydney 09:00–18:00. Nobody can meet with everyone, so the answer is the slot for the most people (one person), as in Level 3.

- Everyone in the same time zone: the result must match Level 3.

## Complexity

The overall approach remains similar to Level 3.

- Time complexity: O(P + N log N + R).

- Space complexity: O(N + R).

Here, P is the number of participants, N is the total number of busy intervals, and R is the number of minutes in the search range, assuming one working interval per person.

The main change is how we represent and process time rather than how we find the meeting slot.
