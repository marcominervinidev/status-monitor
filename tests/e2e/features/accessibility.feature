@issue-8
Feature: Accessibility
  Every page meets WCAG 2.2 level A and AA, as far as axe can check it.

  @ac-1
  Scenario Outline: The page "<page>" has no violations while a target is down
    Given a monitored target with an ongoing incident
    When I open the page "<page>"
    Then the page has no accessibility violations

    Examples:
      | page      |
      | overview  |
      | history   |
      | incidents |

  @ac-1
  Scenario Outline: The page "<page>" has no violations
    Given a monitored target that is up
    When I open the page "<page>"
    Then the page has no accessibility violations

    Examples:
      | page         |
      | add monitor  |
      | edit monitor |
      | not found    |
