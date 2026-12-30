@issue-8
Feature: Incidents
  An incident lasts from the first failed check after a successful one until the next
  successful check.

  @ac-1
  Scenario: A target that starts to answer with an error causes an incident
    Given a monitored target that is up
    When the target becomes "broken"
    Then the monitor becomes "down"
    And the latest check failed with status 500
    And exactly one incident is ongoing for the monitor

  @ac-1
  Scenario: The incident ends when the target answers again
    Given a monitored target with an ongoing incident
    When the target becomes "up"
    Then the monitor becomes "up"
    And that incident has ended and there is no other

  @ac-1
  Scenario: A target that answers too late causes an incident
    Given a monitored target that is up, with a timeout of 1 second
    When the target becomes "slow"
    Then the monitor becomes "down"
    And the latest check failed without a status but with a reason
    And exactly one incident is ongoing for the monitor
