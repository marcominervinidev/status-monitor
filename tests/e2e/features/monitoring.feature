@issue-8
Feature: Following a monitor
  The user adds a monitor and sees outages without reloading the page.

  @ac-1
  Scenario: Adding a monitor
    Given a target that is "up"
    When I add a monitor for the target in the form
    Then the open overview shows the monitor as "Up"
    And its history shows a check with the result "OK"

  @ac-1
  Scenario: Seeing an outage
    Given a monitored target that is up
    When the target becomes "broken"
    Then the open overview shows the monitor as "Down"
    And the incidents page shows its incident as ongoing

  @ac-1
  Scenario: Seeing the end of an outage
    Given a monitored target with an ongoing incident
    When the target becomes "up"
    Then the open overview shows the monitor as "Up"
    And the incidents page shows an end for its incident
