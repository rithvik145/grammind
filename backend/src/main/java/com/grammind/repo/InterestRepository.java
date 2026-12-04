package com.grammind.repo;

import com.grammind.domain.Interest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InterestRepository extends JpaRepository<Interest, Long> {
    List<Interest> findByListingIdOrderByTsAsc(String listingId);
}
