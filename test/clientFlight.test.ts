import { test } from "node:test";
import assert from "node:assert/strict";
import { ClientFlight } from "../src/boss-kit/clientFlight.js";

const FROM = { x: 0, y: 0, z: 2 };
const TO = { x: 4, y: 0, z: 1 };

test("angle 0 leaves level and drops onto the target like the client's", () => {
    const flight = new ClientFlight(0, 0);
    assert.deepEqual(flight.interpolate(FROM, TO, 0), FROM);
    assert.deepEqual(flight.interpolate(FROM, TO, 1), TO);
    assert.equal(flight.interpolate(FROM, TO, 0.5).z, 1.75);
    assert.equal(Math.abs(flight.interpolatePitch(FROM, TO, 0)), 0);
});

test("a raised angle climbs first and still lands on the target", () => {
    const flight = new ClientFlight(32, 0);
    const end = flight.interpolate(FROM, TO, 1);
    assert.ok(Math.abs(end.z - 1) < 1e-9);
    assert.ok(flight.interpolate(FROM, TO, 0.1).z > FROM.z);
    assert.ok(flight.interpolatePitch(FROM, TO, 0) < 0, "nose up while climbing");
    assert.ok(flight.interpolatePitch(FROM, TO, 1) > 0, "nose down while falling");
    assert.ok(Math.abs(flight.interpolatePitch(FROM, TO, 0) + Math.PI / 4) < 1e-9);
});

test("progress starts the flight that far along its path, never past the target", () => {
    assert.equal(new ClientFlight(0, 256).interpolate(FROM, TO, 0).x, 2);
    assert.equal(new ClientFlight(0, 9999).interpolate(FROM, TO, 0).x, 4);
});

test("rise lifts the landing point", () => {
    assert.equal(new ClientFlight(0, 0, 0.5).interpolate(FROM, TO, 1).z, 1.5);
});
