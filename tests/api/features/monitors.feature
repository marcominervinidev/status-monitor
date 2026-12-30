@issue-8
Feature: Monitors
  A monitor is checked by the application on its own, for as long as it exists and is active.

  @ac-1
  Scenario: A new monitor is checked again and again
    Given a target that is "up"
    When I create a monitor for the target
    Then the monitor becomes "up"
    And it is checked successfully at least 3 times

  @ac-1
  Scenario: A changed monitor checks the new address until it is deactivated
    Given a monitored target that is up
    When I point the monitor at a target that is "broken"
    Then the monitor becomes "down"
    And the latest check failed with status 500
    When I deactivate the monitor
    Then it is not checked any more while another monitor is checked twice

  @ac-1
  Scenario: A deleted monitor takes its results and incidents with it
    Given a monitored target with an ongoing incident
    When I delete the monitor
    Then the deletion is answered with 204
    And the monitor and its results are not found
    And no incident is listed for the monitor
